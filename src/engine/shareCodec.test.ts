import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { analyzeDatasetAsync } from './analyzer';
import { shouldRequireSignInForShare } from './dashboardPrefs';
import { buildSampleById } from './samples';
import { getSeoMetaForRoute, parsePublicRoute } from './routes';
import {
  buildSharedReportPayload,
  decodeSharedReport,
  encodeSharedReport,
  MAX_SHARE_URL_LENGTH,
  SHARE_BASE_URL,
  SHARE_BROKEN_MESSAGE,
  SHARE_FORMAT_VERSION,
  SHARE_TOO_LARGE_MESSAGE,
  uint8ArrayToBase64Url,
} from './shareCodec';

test('Share link encode -> decode round-trip preserves E-Commerce numbers, charts, and strips raw rows', async () => {
  const { report } = await analyzeDatasetAsync(buildSampleById('ecommerce'));
  assert.ok(report.cleanedRows.length > 0);

  const encoded = await encodeSharedReport(report);
  assert.equal(encoded.ok, true);
  if (!encoded.ok) return;

  assert.ok(encoded.url.startsWith(`${SHARE_BASE_URL}#r=`));
  assert.ok(encoded.length <= MAX_SHARE_URL_LENGTH, `Expected length <= 60000, got ${encoded.length}`);

  const payload = buildSharedReportPayload(report);
  assert.equal(payload.v, SHARE_FORMAT_VERSION);
  assert.equal('cleanedRows' in payload, false);
  assert.equal('layer1' in payload, false);

  const decoded = await decodeSharedReport(encoded.url);
  assert.equal(decoded.ok, true);
  if (!decoded.ok) return;

  assert.equal(decoded.version, SHARE_FORMAT_VERSION);
  assert.equal(decoded.report.fileName, report.fileName);
  assert.equal(decoded.report.rowCountRaw, report.rowCountRaw);
  assert.equal(decoded.report.rowCountClean, 256);
  assert.equal(decoded.report.primaryMetric?.formattedValue, report.primaryMetric?.formattedValue);
  assert.equal(decoded.report.primaryMetric?.formattedExactValue, '₹35,38,823');
  assert.equal(decoded.report.primaryMetric?.label, report.primaryMetric?.label);
  assert.equal(decoded.report.health.score, 77);
  assert.equal(decoded.report.health.label, report.health.label);
  assert.deepEqual(decoded.report.insights, report.insights);
  assert.deepEqual(decoded.report.managerQuestions, report.managerQuestions);
  assert.deepEqual(decoded.report.periodComparison, report.periodComparison);
  assert.deepEqual(decoded.report.cleaningLog, report.cleaningLog);
  assert.deepEqual(
    decoded.report.charts.map((c) => c.title),
    report.charts.map((c) => c.title)
  );
  assert.deepEqual(decoded.report.charts, report.charts);
  assert.deepEqual(
    decoded.report.columns.map((c) => ({ name: c.name, type: c.type })),
    report.columns.map((c) => ({ name: c.name, type: c.type }))
  );
  assert.equal(decoded.report.cleanedRows.length, 0);
});

test('Share link size guard rejects payloads exceeding 60,000 characters', async () => {
  const { report } = await analyzeDatasetAsync(buildSampleById('ecommerce'));

  // Synthesize high-entropy insights & chart labels so compressed base64url output exceeds 60k chars
  const bloatedReport = {
    ...report,
    charts: Array.from({ length: 18 }, (_, chartIdx) => ({
      ...report.charts[0],
      id: `huge_chart_${chartIdx}`,
      title: `High-Entropy Distribution ${chartIdx}`,
      data: Array.from({ length: 400 }, (__, ptIdx) => ({
        label: `seg_${chartIdx}_${ptIdx}_${Math.sin(chartIdx * 997 + ptIdx * 131).toString(36).slice(2, 12)}`,
        value: Math.round(Math.abs(Math.sin(chartIdx * 17 + ptIdx * 53)) * 1_000_000) / 13,
      })),
    })),
  };

  const result = await encodeSharedReport(bloatedReport);
  assert.equal(result.ok, false);
  if (result.ok) return;

  assert.equal(result.reason, 'too-large');
  assert.ok(result.length > MAX_SHARE_URL_LENGTH);
  assert.equal(result.message, SHARE_TOO_LARGE_MESSAGE);
});

test('Share link decoder cleanly rejects empty, truncated, tampered, and unsupported-version links', async () => {
  const emptyRes = await decodeSharedReport('');
  assert.equal(emptyRes.ok, false);
  assert.equal(emptyRes.message, SHARE_BROKEN_MESSAGE);

  const missingToken = await decodeSharedReport('#other=123');
  assert.equal(missingToken.ok, false);
  assert.equal(missingToken.message, SHARE_BROKEN_MESSAGE);

  const garbageToken = await decodeSharedReport('#r=!!!not_valid_base64url!!!');
  assert.equal(garbageToken.ok, false);
  assert.equal(garbageToken.message, SHARE_BROKEN_MESSAGE);

  const { report } = await analyzeDatasetAsync(buildSampleById('ecommerce'));
  const valid = await encodeSharedReport(report);
  assert.equal(valid.ok, true);
  if (!valid.ok) return;

  // Truncated link
  const truncated = await decodeSharedReport(valid.url.slice(0, Math.floor(valid.url.length / 2)));
  assert.equal(truncated.ok, false);
  assert.equal(truncated.message, SHARE_BROKEN_MESSAGE);

  // Tampered payload bytes inside the compressed DEFLATE stream / central directory
  const midIdx = Math.floor(valid.encoded.length / 2);
  const flipped = valid.encoded.slice(midIdx, midIdx + 4).split('').map((ch) => (ch === 'A' ? 'B' : 'A')).join('');
  const tamperedToken =
    valid.encoded.slice(0, midIdx) + flipped + valid.encoded.slice(midIdx + 4);
  const tampered = await decodeSharedReport(`#r=${tamperedToken}`);
  assert.equal(tampered.ok, false);
  assert.equal(tampered.message, SHARE_BROKEN_MESSAGE);

  // Future/old unsupported format version rejected politely
  const oldPayload = { ...buildSharedReportPayload(report), v: 99 };
  const zip = new JSZip();
  zip.file('r', JSON.stringify(oldPayload));
  const oldBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  const oldUrl = `#r=${uint8ArrayToBase64Url(oldBytes)}`;
  const oldDecoded = await decodeSharedReport(oldUrl);
  assert.equal(oldDecoded.ok, false);
  if (!oldDecoded.ok) {
    assert.equal(oldDecoded.reason, 'unsupported-version');
    assert.equal(oldDecoded.message, SHARE_BROKEN_MESSAGE);
  }
});

test('/share route parses cleanly and sets noindex, nofollow robots directive', () => {
  const route = parsePublicRoute('/share');
  assert.deepEqual(route, { kind: 'share' });
  const meta = getSeoMetaForRoute(route);
  assert.equal(meta.robots, 'noindex, nofollow');
});

test('Guest share-gate allows Sample reports without sign-in while gating non-sample reports', () => {
  assert.equal(shouldRequireSignInForShare(true, 'Sample'), false);
  assert.equal(shouldRequireSignInForShare(true, 'CSV'), true);
  assert.equal(shouldRequireSignInForShare(true, 'Excel'), true);
  assert.equal(shouldRequireSignInForShare(true, 'JSON'), true);
  assert.equal(shouldRequireSignInForShare(true, 'XML'), true);

  assert.equal(shouldRequireSignInForShare(false, 'Sample'), false);
  assert.equal(shouldRequireSignInForShare(false, 'CSV'), false);
});
