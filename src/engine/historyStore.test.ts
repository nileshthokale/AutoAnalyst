import test from 'node:test';
import assert from 'node:assert/strict';
import { runAutoAnalysis } from './analyzer';
import { buildSampleById } from './samples';
import {
  buildHistoryEntry,
  estimateCleanedRowsByteSize,
  MAX_HISTORY_ENTRIES,
  pruneHistoryEntries,
  toHistorySummary,
} from './historyStore';

test('buildHistoryEntry stores full report when cleanedRows is under threshold', () => {
  const sample = buildSampleById('ecommerce');
  const report = runAutoAnalysis(sample, {});

  const entry = buildHistoryEntry(report, {
    savedAt: '2026-11-28T10:00:00.000Z',
  });

  assert.equal(entry.id, report.id);
  assert.equal(entry.datasetName, report.fileName);
  assert.equal(entry.rowCount, report.rowCountClean);
  assert.equal(entry.columnCount, report.columnCount);
  assert.equal(entry.healthScore, report.health.score);
  assert.equal(entry.isSample, true);
  assert.equal(entry.summaryOnly, false);
  assert.ok(entry.headline.length > 0);
  assert.equal(entry.report.cleanedRows.length, report.cleanedRows.length);

  const summary = toHistorySummary(entry);
  assert.equal(summary.datasetName, report.fileName);
  assert.equal(summary.summaryOnly, false);
  assert.equal('report' in summary, false);
});

test('buildHistoryEntry marks entry summaryOnly and strips cleanedRows when size exceeds threshold', () => {
  const sample = buildSampleById('ecommerce');
  const report = runAutoAnalysis(sample, {});
  const actualBytes = estimateCleanedRowsByteSize(report.cleanedRows);
  assert.ok(actualBytes > 100);

  // Set threshold smaller than actualBytes to simulate >8 MB dataset
  const entry = buildHistoryEntry(report, {
    savedAt: '2026-11-28T10:00:00.000Z',
    maxRowsBytes: actualBytes - 10,
  });

  assert.equal(entry.summaryOnly, true);
  assert.equal(entry.report.cleanedRows.length, 0);
  // All dashboard data besides cleanedRows must remain intact
  assert.equal(entry.report.insights.length, report.insights.length);
  assert.equal(entry.report.charts.length, report.charts.length);
  assert.equal(entry.report.managerQuestions.length, report.managerQuestions.length);
  assert.equal(entry.report.health.score, report.health.score);
  assert.equal(entry.report.columns.length, report.columns.length);
});

test('pruneHistoryEntries keeps at most 15 newest entries and removes the oldest', () => {
  const entries = Array.from({ length: 19 }, (_, idx) => ({
    id: `entry-${idx + 1}`,
    savedAt: new Date(Date.UTC(2026, 10, idx + 1, 12, 0, 0)).toISOString(),
  }));

  // Shuffle order to confirm sorting by savedAt descending
  const shuffled = [...entries].reverse();
  const { kept, removedIds } = pruneHistoryEntries(shuffled);

  assert.equal(kept.length, MAX_HISTORY_ENTRIES);
  assert.equal(removedIds.length, 4);
  assert.equal(kept[0].id, 'entry-19');
  assert.equal(kept[14].id, 'entry-5');
  assert.deepEqual(removedIds, ['entry-4', 'entry-3', 'entry-2', 'entry-1']);
});
