import JSZip from 'jszip';
import type {
  AnalysisReport,
  ColumnProfile,
} from './types';

export const SHARE_FORMAT_VERSION = 1;
export const SHARE_BASE_URL = 'https://autooanalyst.vercel.app/share';
export const MAX_SHARE_URL_LENGTH = 60_000;

export const SHARE_TOO_LARGE_MESSAGE =
  'This report is too large to share by link. Download the HTML report instead — it contains everything.';
export const SHARE_BROKEN_MESSAGE = 'This share link is incomplete or broken.';

export interface SharedColumnSummary {
  name: string;
  label: string;
  type: ColumnProfile['type'];
  confidence: number;
  skipped: boolean;
  skipReason?: string;
  overridden?: boolean;
  isCurrency: boolean;
  isPercentage: boolean;
  isYearOrCode: boolean;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  validCount: number;
  outlierCount: number;
}

/**
 * Compact results-only payload stored inside the URL fragment (#r=...).
 * Never contains cleanedRows, preview records, topValues, or Layer 1 raw tables.
 */
export interface SharedReportPayload {
  v: number;
  id: string;
  generatedAt: string;
  fileName: string;
  fileFormat: AnalysisReport['fileFormat'];
  industry: AnalysisReport['industry'];
  industryConfidence: number;
  rowCountRaw: number;
  rowCountClean: number;
  detailRowCount?: number;
  detailSampling?: AnalysisReport['detailSampling'];
  columnCount: number;
  dateRangeLabel: string | null;
  entityNoun: string;
  primaryMetric: AnalysisReport['primaryMetric'];
  moneySummary: AnalysisReport['moneySummary'];
  health: AnalysisReport['health'];
  cleaningLog: AnalysisReport['cleaningLog'];
  skippedColumns: AnalysisReport['skippedColumns'];
  columns: SharedColumnSummary[];
  periodComparison: AnalysisReport['periodComparison'];
  periodComparisonNote?: string | null;
  managerQuestions: AnalysisReport['managerQuestions'];
  insights: AnalysisReport['insights'];
  anomalyAlerts: AnalysisReport['anomalyAlerts'];
  topCorrelations: AnalysisReport['topCorrelations'];
  charts: AnalysisReport['charts'];
  topProducts?: AnalysisReport['topProducts'];
}

export type EncodeSharedReportResult =
  | {
      ok: true;
      url: string;
      encoded: string;
      length: number;
    }
  | {
      ok: false;
      reason: 'too-large';
      length: number;
      message: string;
    };

export type DecodeSharedReportResult =
  | {
      ok: true;
      version: number;
      report: AnalysisReport;
    }
  | {
      ok: false;
      reason: 'empty' | 'broken' | 'unsupported-version';
      message: string;
    };

function toSharedColumnSummary(col: ColumnProfile): SharedColumnSummary {
  return {
    name: col.name,
    label: col.label,
    type: col.type,
    confidence: col.confidence,
    skipped: col.skipped,
    ...(col.skipReason ? { skipReason: col.skipReason } : {}),
    ...(col.overridden ? { overridden: col.overridden } : {}),
    isCurrency: col.isCurrency,
    isPercentage: col.isPercentage,
    isYearOrCode: col.isYearOrCode,
    missingCount: col.missingCount,
    missingPct: col.missingPct,
    uniqueCount: col.uniqueCount,
    validCount: col.validCount,
    outlierCount: col.outlierCount,
  };
}

export function buildSharedReportPayload(report: AnalysisReport): SharedReportPayload {
  return {
    v: SHARE_FORMAT_VERSION,
    id: report.id,
    generatedAt: report.generatedAt,
    fileName: report.fileName,
    fileFormat: report.fileFormat,
    industry: report.industry,
    industryConfidence: report.industryConfidence,
    rowCountRaw: report.rowCountRaw,
    rowCountClean: report.rowCountClean,
    ...(typeof report.detailRowCount === 'number' ? { detailRowCount: report.detailRowCount } : {}),
    ...(report.detailSampling ? { detailSampling: report.detailSampling } : {}),
    columnCount: report.columnCount,
    dateRangeLabel: report.dateRangeLabel,
    entityNoun: report.entityNoun,
    primaryMetric: report.primaryMetric,
    moneySummary: report.moneySummary,
    health: report.health,
    cleaningLog: report.cleaningLog,
    skippedColumns: report.skippedColumns,
    columns: report.columns.map(toSharedColumnSummary),
    periodComparison: report.periodComparison,
    ...(report.periodComparisonNote ? { periodComparisonNote: report.periodComparisonNote } : {}),
    managerQuestions: report.managerQuestions,
    insights: report.insights,
    anomalyAlerts: report.anomalyAlerts,
    topCorrelations: report.topCorrelations,
    ...(report.topProducts ? { topProducts: report.topProducts } : {}),
    charts: report.charts,
  };
}

export function uint8ArrayToBase64Url(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  const base64 = btoa(parts.join(''));
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

export function base64UrlToUint8Array(encoded: string): Uint8Array | null {
  const cleaned = encoded.trim();
  if (!cleaned || !BASE64URL_PATTERN.test(cleaned)) {
    return null;
  }
  const paddedLength = cleaned.length + ((4 - (cleaned.length % 4)) % 4);
  const base64 = cleaned.replace(/-/g, '+').replace(/_/g, '/').padEnd(paddedLength, '=');
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function extractShareTokenFromHash(hashOrUrl: string): string | null {
  if (!hashOrUrl) return null;
  const hashIdx = hashOrUrl.indexOf('#');
  const rawFragment = hashIdx >= 0 ? hashOrUrl.slice(hashIdx + 1) : hashOrUrl;
  const cleaned = rawFragment.replace(/^#/, '').trim();
  if (!cleaned) return null;

  if (cleaned.startsWith('r=')) {
    const token = cleaned.slice(2).split('&')[0]?.trim() ?? '';
    return token || null;
  }

  for (const part of cleaned.split('&')) {
    if (part.startsWith('r=')) {
      const token = part.slice(2).trim();
      return token || null;
    }
  }

  return null;
}

async function compressPayloadJson(json: string): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('r', json);
  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
}

async function decompressPayloadJson(bytes: Uint8Array): Promise<string | null> {
  try {
    const zip = await JSZip.loadAsync(bytes);
    const entry = zip.file('r');
    if (!entry) return null;
    return await entry.async('string');
  } catch {
    return null;
  }
}

export async function encodeSharedReport(
  report: AnalysisReport,
  baseUrl: string = SHARE_BASE_URL
): Promise<EncodeSharedReportResult> {
  const payload = buildSharedReportPayload(report);
  const json = JSON.stringify(payload);
  const compressed = await compressPayloadJson(json);
  const encoded = uint8ArrayToBase64Url(compressed);
  const normalizedBase = baseUrl.replace(/#.*$/, '');
  const url = `${normalizedBase}#r=${encoded}`;

  if (url.length > MAX_SHARE_URL_LENGTH) {
    return {
      ok: false,
      reason: 'too-large',
      length: url.length,
      message: SHARE_TOO_LARGE_MESSAGE,
    };
  }

  return {
    ok: true,
    url,
    encoded,
    length: url.length,
  };
}

function isValidSharedPayload(raw: unknown): raw is SharedReportPayload {
  if (typeof raw !== 'object' || raw === null) return false;
  const obj = raw as Partial<SharedReportPayload>;

  if (typeof obj.v !== 'number' || !Number.isInteger(obj.v)) return false;
  if (typeof obj.fileName !== 'string' || obj.fileName.length === 0) return false;
  if (typeof obj.rowCountRaw !== 'number' || !Number.isFinite(obj.rowCountRaw)) return false;
  if (typeof obj.rowCountClean !== 'number' || !Number.isFinite(obj.rowCountClean)) return false;
  if (typeof obj.columnCount !== 'number' || !Number.isFinite(obj.columnCount)) return false;
  if (typeof obj.health !== 'object' || obj.health === null || typeof obj.health.score !== 'number') {
    return false;
  }
  if (!Array.isArray(obj.columns)) return false;
  if (!Array.isArray(obj.managerQuestions)) return false;
  if (!Array.isArray(obj.insights)) return false;
  if (!Array.isArray(obj.charts)) return false;
  if (!Array.isArray(obj.cleaningLog)) return false;
  if (!Array.isArray(obj.skippedColumns)) return false;
  if (!Array.isArray(obj.moneySummary)) return false;
  if (!Array.isArray(obj.anomalyAlerts)) return false;
  if (!Array.isArray(obj.topCorrelations)) return false;

  return true;
}

export async function decodeSharedReport(hashOrUrl: string): Promise<DecodeSharedReportResult> {
  const token = extractShareTokenFromHash(hashOrUrl);
  if (!token) {
    return { ok: false, reason: 'empty', message: SHARE_BROKEN_MESSAGE };
  }

  const bytes = base64UrlToUint8Array(token);
  if (!bytes || bytes.length === 0) {
    return { ok: false, reason: 'broken', message: SHARE_BROKEN_MESSAGE };
  }

  const json = await decompressPayloadJson(bytes);
  if (!json) {
    return { ok: false, reason: 'broken', message: SHARE_BROKEN_MESSAGE };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, reason: 'broken', message: SHARE_BROKEN_MESSAGE };
  }

  if (
    typeof parsed === 'object' &&
    parsed !== null &&
    'v' in parsed &&
    typeof (parsed as { v: unknown }).v === 'number' &&
    (parsed as { v: number }).v !== SHARE_FORMAT_VERSION
  ) {
    return { ok: false, reason: 'unsupported-version', message: SHARE_BROKEN_MESSAGE };
  }

  if (!isValidSharedPayload(parsed)) {
    return { ok: false, reason: 'broken', message: SHARE_BROKEN_MESSAGE };
  }

  const report: AnalysisReport = {
    id: parsed.id || 'shared-report',
    generatedAt: parsed.generatedAt || new Date().toISOString(),
    fileName: parsed.fileName,
    fileFormat: parsed.fileFormat || 'CSV',
    industry: parsed.industry || 'General Business',
    industryConfidence: parsed.industryConfidence ?? 0,
    rowCountRaw: parsed.rowCountRaw,
    rowCountClean: parsed.rowCountClean,
    ...(typeof parsed.detailRowCount === 'number' ? { detailRowCount: parsed.detailRowCount } : {}),
    ...(parsed.detailSampling ? { detailSampling: parsed.detailSampling } : {}),
    columnCount: parsed.columnCount,
    dateRangeLabel: parsed.dateRangeLabel ?? null,
    entityNoun: parsed.entityNoun || 'records',
    primaryMetric: parsed.primaryMetric ?? null,
    moneySummary: parsed.moneySummary,
    health: parsed.health,
    cleaningLog: parsed.cleaningLog,
    skippedColumns: parsed.skippedColumns,
    columns: parsed.columns.map((c) => ({
      ...c,
      outlierIndices: [],
    })),
    cleanedRows: [],
    periodComparison: parsed.periodComparison ?? null,
    ...(parsed.periodComparisonNote ? { periodComparisonNote: parsed.periodComparisonNote } : {}),
    managerQuestions: parsed.managerQuestions,
    insights: parsed.insights,
    anomalyAlerts: parsed.anomalyAlerts,
    topCorrelations: parsed.topCorrelations,
    charts: parsed.charts,
    topProducts: parsed.topProducts ?? null,
  };

  return {
    ok: true,
    version: parsed.v,
    report,
  };
}
