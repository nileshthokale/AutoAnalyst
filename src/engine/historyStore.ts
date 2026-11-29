import type { AnalysisReport, CleanedRow } from './types';

export const LEGACY_HISTORY_DB_NAME = 'autoanalyst-device-history';
export const GUEST_HISTORY_DB_NAME = 'autoanalyst-guest';
export const LOCAL_HISTORY_DB_NAME = 'autoanalyst-local';
export const HISTORY_DB_NAME = LOCAL_HISTORY_DB_NAME;
export const HISTORY_DB_VERSION = 1;
export const HISTORY_STORE_NAME = 'analyses';
export const MAX_HISTORY_ENTRIES = 15;
export const MAX_CLEANED_ROWS_BYTES = 8 * 1024 * 1024; // ~8 MB threshold
export const LEGACY_MIGRATION_STORAGE_KEY = 'autoanalyst-legacy-history-migrated-v1';

export const HISTORY_PRIVACY_NOTE =
  'Your history is stored only on this device, in this browser, under your account. Other accounts on this device cannot see it.';

export type HistoryScope =
  | { kind: 'local' }
  | { kind: 'guest' }
  | { kind: 'account'; email: string };

export const DEFAULT_HISTORY_SCOPE: HistoryScope = { kind: 'local' };

/**
 * Resolves the isolated IndexedDB database name for a given scope:
 * - Signed-in account -> `autoanalyst-<email lowercased>`
 * - Guest (live site, signed out) -> `autoanalyst-guest`
 * - Local mode (localhost / private LAN, no sign-in) -> `autoanalyst-local`
 */
export function resolveHistoryDbName(scope: HistoryScope = DEFAULT_HISTORY_SCOPE): string {
  if (scope.kind === 'account') {
    const normalized = scope.email.trim().toLowerCase();
    return normalized ? `autoanalyst-${normalized}` : GUEST_HISTORY_DB_NAME;
  }
  if (scope.kind === 'guest') {
    return GUEST_HISTORY_DB_NAME;
  }
  return LOCAL_HISTORY_DB_NAME;
}

export interface HistoryEntrySummary {
  id: string;
  datasetName: string;
  fileFormat: AnalysisReport['fileFormat'];
  industry: AnalysisReport['industry'];
  savedAt: string; // ISO timestamp
  rowCount: number; // Always total full-file clean rows
  columnCount: number;
  healthScore: number;
  healthLabel: AnalysisReport['health']['label'];
  headline: string;
  isSample: boolean;
  summaryOnly: boolean;
  detailSampled?: boolean;
  detailSampledRows?: number;
}

export interface HistoryEntry extends HistoryEntrySummary {
  report: AnalysisReport;
}

/**
 * Estimates serialized UTF-8 byte size of cleanedRows so large tables (> ~8 MB)
 * can be stored as summary-only without blowing browser storage quotas.
 * For large row arrays (>10,000 rows), estimates from a slice to avoid allocating a giant JSON string.
 */
export function estimateCleanedRowsByteSize(rows: CleanedRow[]): number {
  if (!rows || rows.length === 0) return 2;
  try {
    if (rows.length > 10_000) {
      const sampleCount = 250;
      const sampleStr = JSON.stringify(rows.slice(0, sampleCount));
      const sampleBytes =
        typeof TextEncoder !== 'undefined'
          ? new TextEncoder().encode(sampleStr).byteLength
          : sampleStr.length * 2;
      return Math.ceil((sampleBytes / sampleCount) * rows.length);
    }
    const serialized = JSON.stringify(rows);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(serialized).byteLength;
    }
    return serialized.length * 2;
  } catch {
    // Fallback heuristic if stringification hits memory limits
    return MAX_CLEANED_ROWS_BYTES + 1;
  }
}

export function extractReportHeadline(report: AnalysisReport): string {
  const leadInsight = report.insights[0]?.headline?.trim();
  if (leadInsight) return leadInsight;
  const firstAnswer = report.managerQuestions[0]?.answer?.trim();
  if (firstAnswer) return firstAnswer;
  if (report.primaryMetric) {
    return `${report.primaryMetric.label}: ${report.primaryMetric.formattedValue}`;
  }
  return `${report.industry} dataset analysed (${report.rowCountClean} clean rows)`;
}

/**
 * Builds a storable HistoryEntry from a completed AnalysisReport.
 * If cleanedRows exceeds ~8 MB, strips cleanedRows and flags summaryOnly = true.
 */
export function buildHistoryEntry(
  report: AnalysisReport,
  options?: { savedAt?: string; maxRowsBytes?: number }
): HistoryEntry {
  const maxRowsBytes = options?.maxRowsBytes ?? MAX_CLEANED_ROWS_BYTES;
  const savedAt = options?.savedAt ?? new Date().toISOString();
  const rowsBytes = estimateCleanedRowsByteSize(report.cleanedRows);
  const summaryOnly = rowsBytes > maxRowsBytes;

  const storedReport: AnalysisReport = summaryOnly
    ? { ...report, cleanedRows: [] }
    : report;

  return {
    id: report.id,
    datasetName: report.fileName,
    fileFormat: report.fileFormat,
    industry: report.industry,
    savedAt,
    rowCount: report.rowCountClean,
    columnCount: report.columnCount,
    healthScore: report.health.score,
    healthLabel: report.health.label,
    headline: extractReportHeadline(report),
    isSample: report.fileFormat === 'Sample',
    summaryOnly,
    detailSampled: Boolean(report.detailSampling),
    detailSampledRows: report.detailSampling?.sampledRows,
    report: storedReport,
  };
}

export function toHistorySummary(entry: HistoryEntry): HistoryEntrySummary {
  return {
    id: entry.id,
    datasetName: entry.datasetName,
    fileFormat: entry.fileFormat,
    industry: entry.industry,
    savedAt: entry.savedAt,
    rowCount: entry.rowCount,
    columnCount: entry.columnCount,
    healthScore: entry.healthScore,
    healthLabel: entry.healthLabel,
    headline: entry.headline,
    isSample: entry.isSample,
    summaryOnly: entry.summaryOnly,
    detailSampled: entry.detailSampled,
    detailSampledRows: entry.detailSampledRows,
  };
}

/**
 * Sorts entries newest-first by savedAt and returns the kept entries (at most maxEntries)
 * alongside the IDs of older entries to remove.
 */
export function pruneHistoryEntries<T extends { id: string; savedAt: string }>(
  entries: T[],
  maxEntries: number = MAX_HISTORY_ENTRIES
): { kept: T[]; removedIds: string[] } {
  const sorted = [...entries].sort((a, b) => {
    const timeDiff = Date.parse(b.savedAt) - Date.parse(a.savedAt);
    if (!Number.isNaN(timeDiff) && timeDiff !== 0) return timeDiff;
    return b.savedAt.localeCompare(a.savedAt);
  });

  const kept = sorted.slice(0, maxEntries);
  const removedIds = sorted.slice(maxEntries).map((e) => e.id);
  return { kept, removedIds };
}

export function formatHistoryDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

/* =========================================================================
 * Per-Account IndexedDB Persistence Layer (Device-only, zero network calls)
 * ========================================================================= */

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openHistoryDbByName(dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error('IndexedDB is not available in this browser context.'));
      return;
    }

    const request = window.indexedDB.open(dbName, HISTORY_DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(HISTORY_STORE_NAME)) {
        const store = db.createObjectStore(HISTORY_STORE_NAME, { keyPath: 'id' });
        store.createIndex('savedAt', 'savedAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open history database.'));
  });
}

function deleteDatabaseByName(dbName: string): Promise<void> {
  return new Promise((resolve) => {
    if (!hasIndexedDb()) {
      resolve();
      return;
    }
    try {
      const req = window.indexedDB.deleteDatabase(dbName);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

function runIdbTransaction<T>(
  dbName: string,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openHistoryDbByName(dbName).then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        let resultValue: T;
        const tx = db.transaction(HISTORY_STORE_NAME, mode);
        const store = tx.objectStore(HISTORY_STORE_NAME);
        const req = action(store);

        req.onsuccess = () => {
          resultValue = req.result;
        };
        req.onerror = () => {
          reject(req.error ?? new Error('History storage operation failed.'));
        };
        tx.oncomplete = () => {
          db.close();
          resolve(resultValue);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error('History storage transaction failed.'));
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error ?? new Error('History storage transaction aborted.'));
        };
      })
  );
}

async function doesDatabaseExist(dbName: string): Promise<boolean | null> {
  if (!hasIndexedDb()) return false;
  try {
    const idb = window.indexedDB as IDBFactory & {
      databases?: () => Promise<Array<{ name?: string }>>;
    };
    if (typeof idb.databases === 'function') {
      const list = await idb.databases();
      return list.some((info) => info.name === dbName);
    }
  } catch {
    // Fallback to open-and-inspect when databases() is unavailable
  }
  return null;
}

/**
 * One-time migration from the legacy shared IndexedDB (`autoanalyst-device-history`)
 * into the FIRST account that signs in after per-account database isolation.
 * Preserves existing analyses without deleting them, transfers them exclusively to
 * the claiming account, and removes the old shared DB so subsequent accounts never see them.
 */
export async function migrateLegacyHistoryToAccount(
  email: string
): Promise<{ migratedCount: number; alreadyMigrated: boolean }> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !hasIndexedDb()) {
    return { migratedCount: 0, alreadyMigrated: false };
  }

  try {
    const claimedBy = window.localStorage.getItem(LEGACY_MIGRATION_STORAGE_KEY);
    if (claimedBy) {
      return { migratedCount: 0, alreadyMigrated: true };
    }
  } catch {
    // Continue safely if localStorage is restricted
  }

  try {
    const exists = await doesDatabaseExist(LEGACY_HISTORY_DB_NAME);
    if (exists === false) {
      try {
        window.localStorage.setItem(LEGACY_MIGRATION_STORAGE_KEY, normalizedEmail);
      } catch {
        // Ignore storage write errors
      }
      return { migratedCount: 0, alreadyMigrated: false };
    }

    const legacyEntries = await runIdbTransaction<HistoryEntry[]>(
      LEGACY_HISTORY_DB_NAME,
      'readonly',
      (store) => store.getAll()
    );

    if (legacyEntries && legacyEntries.length > 0) {
      const targetDbName = resolveHistoryDbName({ kind: 'account', email: normalizedEmail });
      const targetDb = await openHistoryDbByName(targetDbName);

      await new Promise<void>((resolve, reject) => {
        const tx = targetDb.transaction(HISTORY_STORE_NAME, 'readwrite');
        const store = tx.objectStore(HISTORY_STORE_NAME);

        for (const item of legacyEntries) {
          if (item && typeof item.id === 'string') {
            store.put(item);
          }
        }

        const getAllReq = store.getAll();
        getAllReq.onsuccess = () => {
          const all = (getAllReq.result as HistoryEntry[]) || [];
          const { removedIds } = pruneHistoryEntries(all, MAX_HISTORY_ENTRIES);
          for (const id of removedIds) {
            store.delete(id);
          }
        };

        tx.oncomplete = () => {
          targetDb.close();
          resolve();
        };
        tx.onerror = () => {
          targetDb.close();
          reject(tx.error ?? new Error('Failed to migrate legacy history entries.'));
        };
        tx.onabort = () => {
          targetDb.close();
          reject(tx.error ?? new Error('Legacy history migration aborted.'));
        };
      });

      // Clear and remove the old shared DB only AFTER the account DB transaction committed
      await deleteDatabaseByName(LEGACY_HISTORY_DB_NAME);

      try {
        window.localStorage.setItem(LEGACY_MIGRATION_STORAGE_KEY, normalizedEmail);
      } catch {
        // Ignore storage write errors
      }

      return { migratedCount: legacyEntries.length, alreadyMigrated: false };
    }

    // Legacy DB was empty; remove empty stub and mark claimed
    await deleteDatabaseByName(LEGACY_HISTORY_DB_NAME);
    try {
      window.localStorage.setItem(LEGACY_MIGRATION_STORAGE_KEY, normalizedEmail);
    } catch {
      // Ignore storage write errors
    }
    return { migratedCount: 0, alreadyMigrated: false };
  } catch {
    return { migratedCount: 0, alreadyMigrated: false };
  }
}

/**
 * Saves a completed AnalysisReport to the active account's (or guest/local) IndexedDB
 * database and prunes any entries beyond the 15 most recent. Never throws to callers.
 */
export async function saveAnalysisToHistory(
  report: AnalysisReport,
  scope: HistoryScope = DEFAULT_HISTORY_SCOPE
): Promise<HistoryEntrySummary | null> {
  if (!hasIndexedDb()) return null;

  const dbName = resolveHistoryDbName(scope);
  let entry = buildHistoryEntry(report);

  const persistWithPrune = async (candidate: HistoryEntry): Promise<void> => {
    const db = await openHistoryDbByName(dbName);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(HISTORY_STORE_NAME, 'readwrite');
      const store = tx.objectStore(HISTORY_STORE_NAME);

      store.put(candidate);

      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const all = (getAllReq.result as HistoryEntry[]) || [];
        const { removedIds } = pruneHistoryEntries(all, MAX_HISTORY_ENTRIES);
        for (const id of removedIds) {
          store.delete(id);
        }
      };

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to save history entry.'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error('History save aborted.'));
      };
    });
  };

  try {
    await persistWithPrune(entry);
    return toHistorySummary(entry);
  } catch {
    // If storage quota was exceeded with full rows, retry once as summary-only
    if (!entry.summaryOnly) {
      try {
        entry = {
          ...entry,
          summaryOnly: true,
          report: { ...entry.report, cleanedRows: [] },
        };
        await persistWithPrune(entry);
        return toHistorySummary(entry);
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function listHistorySummaries(
  scope: HistoryScope = DEFAULT_HISTORY_SCOPE
): Promise<HistoryEntrySummary[]> {
  if (!hasIndexedDb()) return [];
  const dbName = resolveHistoryDbName(scope);
  try {
    const all = await runIdbTransaction<HistoryEntry[]>(dbName, 'readonly', (store) =>
      store.getAll()
    );
    const { kept } = pruneHistoryEntries(all || [], MAX_HISTORY_ENTRIES);
    return kept.map(toHistorySummary);
  } catch {
    return [];
  }
}

export async function getHistoryEntry(
  id: string,
  scope: HistoryScope = DEFAULT_HISTORY_SCOPE
): Promise<HistoryEntry | null> {
  if (!hasIndexedDb()) return null;
  const dbName = resolveHistoryDbName(scope);
  try {
    const entry = await runIdbTransaction<HistoryEntry | undefined>(dbName, 'readonly', (store) =>
      store.get(id)
    );
    return entry ?? null;
  } catch {
    return null;
  }
}

export async function deleteHistoryEntry(
  id: string,
  scope: HistoryScope = DEFAULT_HISTORY_SCOPE
): Promise<void> {
  if (!hasIndexedDb()) return;
  const dbName = resolveHistoryDbName(scope);
  try {
    await runIdbTransaction(dbName, 'readwrite', (store) => store.delete(id));
  } catch {
    // Ignore restricted browser storage errors
  }
}

export async function clearAllHistory(
  scope: HistoryScope = DEFAULT_HISTORY_SCOPE
): Promise<void> {
  if (!hasIndexedDb()) return;
  const dbName = resolveHistoryDbName(scope);
  try {
    await runIdbTransaction(dbName, 'readwrite', (store) => store.clear());
  } catch {
    // Ignore restricted browser storage errors
  }
}
