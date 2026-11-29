import { formatIndianNumber } from './formatters';
import { sampleSpreadEvenly } from './parsers';
import type {
  CleanedCell,
  CleanedRow,
  CleaningAction,
  DetailSamplingInfo,
  Layer1CategoryTotal,
  Layer1ColumnStats,
  Layer1Summary,
  ParsedDataset,
  RawRow,
} from './types';
import {
  formatMobileSamplingNotice,
  MOBILE_DETAIL_MAX_ROWS,
} from './uploadLimits';

const MISSING_TOKENS = new Set([
  '',
  'null',
  'none',
  'na',
  'n/a',
  'nan',
  'nil',
  '-',
  '--',
  '?',
  'undefined',
  '#n/a',
  '#value!',
]);

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const PLAIN_NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

export function isMissingValue(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (typeof value === 'number') return !Number.isFinite(value);
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) return true;
    if (trimmed.length > 10) return false;
    return MISSING_TOKENS.has(trimmed.toLowerCase());
  }
  const str = String(value).trim().toLowerCase();
  return MISSING_TOKENS.has(str);
}

/**
 * Parse a currency/percentage/comma-formatted numeric string.
 * Handles Indian text money formats like "₹1,165/-", "Rs. 2053", "INR 4,500", "(1,200)", and plain "293".
 * Fast-paths plain numbers to stay fast across 100k+ rows.
 */
export function parseNumericText(raw: unknown): {
  value: number;
  wasFormattedText: boolean;
  hasCurrency: boolean;
  hasPercent: boolean;
  hasCommas: boolean;
  hasSlashDash: boolean;
} | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return {
      value: raw,
      wasFormattedText: false,
      hasCurrency: false,
      hasPercent: false,
      hasCommas: false,
      hasSlashDash: false,
    };
  }
  if (raw === null || raw === undefined || raw === '') return null;
  const original = typeof raw === 'string' ? raw.trim() : String(raw).trim();
  if (!original) return null;

  // Ultra-fast path for plain positive/decimal numbers like "10", "1499.50"
  const c0 = original.charCodeAt(0);
  if (c0 >= 48 && c0 <= 57 && PLAIN_NUMBER_RE.test(original)) {
    const parsed = Number(original);
    if (Number.isFinite(parsed)) {
      return {
        value: parsed,
        wasFormattedText: false,
        hasCurrency: false,
        hasPercent: false,
        hasCommas: false,
        hasSlashDash: false,
      };
    }
  }

  if (original.length <= 10 && MISSING_TOKENS.has(original.toLowerCase())) return null;

  // Don't treat date-like strings as numbers
  if (/\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4}/.test(original)) return null;

  const hasSlashDash = /\/\s*[-–—]\s*(?:only)?$/i.test(original);
  const hasCurrencyToken = /(?:₹|\brs\.?(?=\s*[\d(+-])|\brs\.?$|(?:\b|^)inr(?:\b|$)|\$|€|£)/i.test(
    original
  );
  const hasCurrency = hasCurrencyToken || hasSlashDash;
  const hasPercent = original.charCodeAt(original.length - 1) === 37; // '%'
  const hasCommas = original.includes(',');

  // Don't treat formatted phone numbers (no currency symbols) as numbers
  if (!hasCurrency && /^\+?\d[\d\s\-]{8,14}$/.test(original) && /[\s\-+]/.test(original)) {
    return null;
  }

  let s = original;
  let negative = false;

  // Accounting negative format: (1,200) or (₹1,200/-) -> -1200
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }

  // Strip Indian trailing "/-" or "/–" (with optional "only")
  s = s.replace(/\s*\/\s*[-–—]\s*(?:only)?$/i, '').trim();

  // Handle leading negative/positive sign before currency token (e.g. "-₹1,200", "-Rs. 500")
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }

  // Strip leading currency symbols/codes: ₹, Rs., Rs, INR, $, €, £
  s = s.replace(/^(?:rs\.?|inr|₹|\$|€|£)\s*/i, '').trim();

  // Handle sign after currency token (e.g. "₹ -1,200", "Rs. -500")
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }

  // Strip trailing currency symbols/codes or percentage sign
  s = s.replace(/\s*(?:inr|rs\.?|₹|\$|€|£|%)$/i, '').trim();

  // Strip commas and remaining spaces (e.g., "Rs. 2 053" or "1, 165")
  const hadSpacesInside = /\s/.test(s);
  s = s.replace(/,/g, '').replace(/\s+/g, '');

  if (!PLAIN_NUMBER_RE.test(s)) return null;
  const parsed = Number(s);
  if (!Number.isFinite(parsed)) return null;

  return {
    value: negative ? -parsed : parsed,
    wasFormattedText:
      hasCurrency || hasSlashDash || hasPercent || hasCommas || negative || hadSpacesInside,
    hasCurrency,
    hasPercent,
    hasCommas,
    hasSlashDash,
  };
}

/**
 * Fast-path check for already-normalized ISO YYYY-MM-DD (or YYYY-MM-DD HH:MM) strings.
 */
export function extractFastIsoDate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const len = raw.length;
  if (len < 10) return null;
  if (raw.charCodeAt(4) !== 45 || raw.charCodeAt(7) !== 45) return null;
  const y =
    (raw.charCodeAt(0) - 48) * 1000 +
    (raw.charCodeAt(1) - 48) * 100 +
    (raw.charCodeAt(2) - 48) * 10 +
    (raw.charCodeAt(3) - 48);
  const m = (raw.charCodeAt(5) - 48) * 10 + (raw.charCodeAt(6) - 48);
  const d = (raw.charCodeAt(8) - 48) * 10 + (raw.charCodeAt(9) - 48);
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  if (len === 10 || raw.charCodeAt(10) === 32 || raw.charCodeAt(10) === 84) {
    return raw.slice(0, 10);
  }
  return null;
}

/**
 * Parse diverse date formats into canonical YYYY-MM-DD (or YYYY-MM-DD HH:MM if time present).
 * Strongly supports dd/mm/yyyy (Indian standard), yyyy-mm-dd, dd-mm-yyyy, dd MMM yyyy.
 */
export function parseDateText(
  raw: unknown,
  preferDayFirst = true
): { isoDate: string; isoFull: string; formatTag: string } | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') return null;
  const s = typeof raw === 'string' ? raw.trim() : String(raw).trim();
  if (!s) return null;

  // Fast path for exact canonical YYYY-MM-DD
  if (s.length === 10 && s.charCodeAt(4) === 45 && s.charCodeAt(7) === 45) {
    const fast = extractFastIsoDate(s);
    if (fast) {
      const y = +s.slice(0, 4);
      const m = +s.slice(5, 7);
      const d = +s.slice(8, 10);
      if (isValidYMD(y, m, d)) {
        return { isoDate: s, isoFull: s, formatTag: 'yyyy-mm-dd' };
      }
    }
  }

  if (s.length <= 10 && MISSING_TOKENS.has(s.toLowerCase())) return null;

  // Reject pure numbers (e.g. years or prices)
  if (/^\d+(\.\d+)?$/.test(s)) return null;

  // 1. ISO: YYYY-MM-DD with optional time
  const isoMatch = s.match(
    /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (isoMatch) {
    const [, y, m, d, hh, mm] = isoMatch;
    if (isValidYMD(+y, +m, +d)) {
      const isoDate = `${y}-${pad2(+m)}-${pad2(+d)}`;
      const isoFull = hh !== undefined ? `${isoDate} ${pad2(+hh)}:${pad2(+mm)}` : isoDate;
      return { isoDate, isoFull, formatTag: 'yyyy-mm-dd' };
    }
  }

  // 2. Slash or Dash: DD/MM/YYYY or MM/DD/YYYY with optional time
  const dmyMatch = s.match(
    /^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (dmyMatch) {
    const [, p1, p2, p3, hh, mm] = dmyMatch;
    let year = +p3;
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    let day = +p1;
    let month = +p2;

    if (day > 12 && month <= 12) {
      // Unambiguously DD/MM/YYYY
    } else if (month > 12 && day <= 12) {
      // Unambiguously MM/DD/YYYY
      const tmp = day;
      day = month;
      month = tmp;
    } else if (!preferDayFirst) {
      const tmp = day;
      day = month;
      month = tmp;
    }

    if (isValidYMD(year, month, day)) {
      const isoDate = `${year}-${pad2(month)}-${pad2(day)}`;
      const isoFull = hh !== undefined ? `${isoDate} ${pad2(+hh)}:${pad2(+mm)}` : isoDate;
      return { isoDate, isoFull, formatTag: 'dd/mm/yyyy' };
    }
  }

  // 3. Named month: DD MMM YYYY or MMM DD, YYYY
  const namedDmy = s.match(/^(\d{1,2})[\s\-]([A-Za-z]{3,9})[\s\-,]+(\d{4})/);
  if (namedDmy) {
    const [, d, monStr, y] = namedDmy;
    const m = MONTH_MAP[monStr.toLowerCase()];
    if (m && isValidYMD(+y, m, +d)) {
      const isoDate = `${y}-${pad2(m)}-${pad2(+d)}`;
      return { isoDate, isoFull: isoDate, formatTag: 'dd MMM yyyy' };
    }
  }

  const namedMdy = s.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})/);
  if (namedMdy) {
    const [, monStr, d, y] = namedMdy;
    const m = MONTH_MAP[monStr.toLowerCase()];
    if (m && isValidYMD(+y, m, +d)) {
      const isoDate = `${y}-${pad2(m)}-${pad2(+d)}`;
      return { isoDate, isoFull: isoDate, formatTag: 'MMM dd yyyy' };
    }
  }

  return null;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

const DAYS_IN_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isValidYMD(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1) return false;
  let maxDay = DAYS_IN_MONTH[month];
  if (month === 2 && ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0)) {
    maxDay = 29;
  }
  return day <= maxDay;
}

/**
 * Checks if a column name or values represent a PIN code, phone number, or calendar year
 * so they are NOT converted into measurable financial/continuous numbers.
 */
export function isCodePhoneOrYearColumn(colName: string, nonMissingStrings: string[]): boolean {
  const lower = colName.toLowerCase();
  if (
    /(?:pin_?code|pincode|zip_?code|zipcode|postal|phone|mobile|contact_?no|tel\b|aadhaar|pan_?no|account_?no|card_?no)/.test(
      lower
    )
  ) {
    return true;
  }
  if (/\byear\b|fiscal_?yr|birth_?year|fy\b/.test(lower)) {
    return true;
  }

  if (nonMissingStrings.length === 0) return false;

  const sample = nonMissingStrings.slice(0, 120);
  const allPlainDigits = sample.every((s) => /^\+?\d[\d\s\-]*$/.test(s));
  if (!allPlainDigits) return false;

  const digitsOnly = sample.map((s) => s.replace(/[\s\-+]/g, ''));

  const phoneHits = digitsOnly.filter((d) => /^(?:91)?[6-9]\d{9}$/.test(d)).length;
  if (phoneHits / sample.length >= 0.85) return true;

  const yearHits = digitsOnly.filter((d) => /^(19[5-9]\d|20[0-3]\d)$/.test(d)).length;
  if (yearHits / sample.length >= 0.9) return true;

  return false;
}

export interface ColumnCleaningMeta {
  hasCurrency: boolean;
  hasPercent: boolean;
  dateNormalizedCount: number;
  numberParsedCount: number;
  currencySymbolsCleaned: number;
  slashDashCleaned: number;
  commasCleaned: number;
  percentCleaned: number;
  dateFormatsSeen: string[];
  missingCount: number;
  isCodePhoneOrYear: boolean;
  mode?: 'date' | 'number' | 'text';
}

export interface CleaningResult {
  cleanedRows: CleanedRow[];
  rawRowCount: number;
  cleanRowCount: number; // Always exact FULL-FILE clean row count
  summaryRowsRemoved: number;
  duplicateRowsRemoved: number;
  brokenValuesFixed: number;
  missingCellsTotal: number;
  totalCells: number;
  cleaningLog: CleaningAction[];
  columnMeta: Record<string, ColumnCleaningMeta>;
  layer1: Layer1Summary;
  detailSampling?: DetailSamplingInfo;
}

const TOTAL_LABEL_RE =
  /^(?:grand\s+total|sub[\s-]?total|overall\s+total|net\s+total|sum\s+total|total|totals)(?:\s+(?:amount|sales|revenue|value|sum|all|orders|rows))?\s*:?$/i;

function isSummaryValues(values: unknown[], colCount: number): boolean {
  if (colCount === 0) return false;
  let populatedCount = 0;
  let labelMatchCount = 0;
  let nonLabelStrings: string[] | null = null;

  for (let i = 0; i < colCount; i++) {
    const v = values[i];
    if (!isMissingValue(v)) {
      populatedCount++;
      const s = typeof v === 'string' ? v.trim() : String(v).trim();
      if (TOTAL_LABEL_RE.test(s)) {
        labelMatchCount++;
      } else {
        if (!nonLabelStrings) nonLabelStrings = [];
        nonLabelStrings.push(s);
      }
    }
  }

  if (populatedCount === 0 || labelMatchCount === 0) return false;

  const emptyCount = colCount - populatedCount;
  const emptyRatio = emptyCount / colCount;

  if (colCount <= 2) return true;
  if (emptyRatio >= 0.4 || populatedCount <= Math.ceil(colCount / 2)) {
    return true;
  }
  if (emptyCount >= 1 && nonLabelStrings && nonLabelStrings.length > 0) {
    if (nonLabelStrings.every((s) => parseNumericText(s) !== null)) {
      return true;
    }
  }
  return false;
}

/**
 * Detect summary/totals rows (e.g. "Total", "Grand Total", "Subtotal") whose cells are mostly empty
 * or contain only summary totals alongside blank descriptive columns.
 */
export function isSummaryTotalRow(row: RawRow, columns: string[]): boolean {
  const vals = new Array<unknown>(columns.length);
  for (let i = 0; i < columns.length; i++) {
    vals[i] = row[columns[i]];
  }
  return isSummaryValues(vals, columns.length);
}

interface Layer1ColumnAccumulator {
  name: string;
  validCount: number;
  missingCount: number;
  numericCount: number;
  sum: number;
  mean: number;
  m2: number;
  min: number;
  max: number;
  minDate: string | null;
  maxDate: string | null;
  freqMap: Map<string, number> | null;
  catMeasureSums: Map<string, Record<string, number>> | null;
  highCardinality: boolean;
}

const LAYER1_MAX_TRACKED_CATEGORIES = 500;
const LAYER1_MAX_MEASURE_SUM_CATEGORIES = 100;

const EXPLICIT_PERCENT_NAME_RE =
  /(?:pct\b|percent|%|interest_?rate|tax_?rate|gst_?rate|cgst_?rate|sgst_?rate|igst_?rate|discount_?rate|return_?rate|conversion_?rate|click_?rate|bounce_?rate|attrition_?rate|churn_?rate|growth_?rate|pass_?rate|completion_?rate|occupancy_?rate|utilization_?rate|margin_?pct|discount_?pct|gst_?pct|tax_?pct|ctr\b|cvr\b|humidity|ratio\b)/i;

const LOOSE_PERCENT_NAME_RE =
  /(?:^discount$|^margin$|^interest$|^gst$|^tax$|^cgst$|^sgst$|^igst$)/i;

const MONETARY_NAME_RE =
  /(?:price|revenue|sales|amount|amt\b|balance|salary|cost|order_?value|loan|inr|rs\b|rupee|fee|spend|mrp\b|ptr\b|pts\b|budget|profit|income|ctc|pay\b|paid|payable|bill|invoice_?val|tuition|stipend|subtotal|sub_?total|grand_?total|net_?total|gross|tariff|charge|valuation|stock_?value|inventory_?value|purchase_?rate|sale_?rate|selling_?rate|unit_?rate|item_?rate|base_?rate|net_?rate|landing_?rate|wholesale_?rate|retail_?rate|buying_?rate|cost_?rate|billing_?rate|strip_?rate|pack_?rate|box_?rate|rate_?inr|rate_?rs|gst_?amt|tax_?amt|discount_?amt|round_?off)/i;

/**
 * Single-pass streaming cleaner & Layer 1 running aggregator.
 * - Computes exact Layer 1 full-file aggregates (row counts, numeric sum/count/mean/min/max/stdDev,
 *   date range, missing counts, top category values & their measure totals, duplicate/summary counts)
 *   on EVERY device with ZERO sampling in Layer 1.
 * - Retains Layer 2 detail rows:
 *   - Desktop (!isMobile): ALL clean rows, no cap.
 *   - Mobile (isMobile): ALL clean rows up to 30,000; above 30,000, maintains an evenly spread
 *     sample across the entire file using power-of-two stride decimation + deterministic spread finish
 *     (never the first 30,000 rows, never holding all rows in memory).
 */
export class StreamingCleaner {
  private readonly columns: string[];
  private readonly colCount: number;
  private readonly isMobile: boolean;
  private readonly colModes: ('date' | 'number' | 'text')[];
  private readonly columnMeta: Record<string, ColumnCleaningMeta> = {};
  private readonly metaList: ColumnCleaningMeta[];
  private readonly dateFormatSets: Set<string>[];
  private readonly l1Accs: Layer1ColumnAccumulator[];
  private readonly numericColIndices: number[] = [];
  private readonly categoryColIndices: number[] = [];

  private readonly seenKeys = new Set<string>();
  private detailRows: CleanedRow[] = [];
  private stride = 1;
  private lastCleanRow: CleanedRow | null = null;
  private lastCleanRowIdx = -1;

  public rawRowCount = 0;
  public cleanRowCount = 0;
  private summaryRowsRemoved = 0;
  private duplicateRowsRemoved = 0;
  private brokenValuesFixed = 0;
  private missingCellsTotal = 0;

  constructor(
    columns: string[],
    sniffRows: unknown[][],
    options?: { isMobile?: boolean }
  ) {
    this.columns = columns;
    this.colCount = columns.length;
    this.isMobile = Boolean(options?.isMobile);
    this.colModes = new Array(this.colCount);
    this.metaList = new Array(this.colCount);
    this.dateFormatSets = new Array(this.colCount);
    this.l1Accs = new Array(this.colCount);

    // Filter sniff rows identically to Steps 0-1 before sniffing column modes
    const sniffUnique: unknown[][] = [];
    const sniffSeen = new Set<string>();
    for (let r = 0; r < sniffRows.length; r++) {
      const vals = sniffRows[r];
      let allEmpty = true;
      for (let c = 0; c < this.colCount; c++) {
        if (!isMissingValue(vals[c])) {
          allEmpty = false;
          break;
        }
      }
      if (allEmpty) continue;
      if (isSummaryValues(vals, this.colCount)) continue;
      let sig = '';
      for (let c = 0; c < this.colCount; c++) {
        const v = vals[c];
        sig += (c > 0 ? '\u0001' : '') + (v === null || v === undefined ? '' : String(v).trim());
      }
      if (sniffSeen.has(sig)) continue;
      sniffSeen.add(sig);
      sniffUnique.push(vals);
    }

    for (let c = 0; c < this.colCount; c++) {
      const col = columns[c];
      const nonMissing: string[] = [];

      for (let r = 0; r < sniffUnique.length; r++) {
        const v = sniffUnique[r][c];
        if (!isMissingValue(v)) {
          nonMissing.push(typeof v === 'string' ? v.trim() : String(v).trim());
        }
      }

      const isProtectedCode = isCodePhoneOrYearColumn(col, nonMissing);

      let dateHits = 0;
      let numHits = 0;
      let currencyHits = 0;
      let percentHits = 0;
      let maxAbsNum = 0;
      const formatsSeen = new Set<string>();

      for (let i = 0; i < nonMissing.length; i++) {
        const val = nonMissing[i];
        const d = parseDateText(val, true);
        if (d) {
          dateHits++;
          formatsSeen.add(d.formatTag);
          continue;
        }
        if (!isProtectedCode) {
          const n = parseNumericText(val);
          if (n) {
            numHits++;
            if (Math.abs(n.value) > maxAbsNum) maxAbsNum = Math.abs(n.value);
            if (n.hasCurrency) currencyHits++;
            if (n.hasPercent) percentHits++;
          }
        }
      }

      const nCount = Math.max(1, nonMissing.length);
      const numRatio = numHits / nCount;

      let mode: 'date' | 'number' | 'text' = 'text';
      if (dateHits / nCount >= 0.75) {
        mode = 'date';
      } else if (!isProtectedCode && (numRatio >= 0.7 || (currencyHits > 0 && numRatio >= 0.6))) {
        mode = 'number';
      }

      const isExplicitPercentName = EXPLICIT_PERCENT_NAME_RE.test(col);
      const isLoosePercentName = LOOSE_PERCENT_NAME_RE.test(col.trim());
      const isMonetaryName = MONETARY_NAME_RE.test(col);

      let hasCurrency = false;
      let hasPercent = false;
      if (mode === 'number' && numHits > 0) {
        if (percentHits > 0) {
          hasPercent = true;
        } else if (currencyHits > 0) {
          hasCurrency = true;
        } else if (isMonetaryName && !isExplicitPercentName) {
          hasCurrency = true;
        } else if ((isExplicitPercentName || isLoosePercentName) && maxAbsNum <= 200) {
          hasPercent = true;
        }
      }

      this.colModes[c] = mode;
      this.dateFormatSets[c] = formatsSeen;

      const meta: ColumnCleaningMeta = {
        hasCurrency,
        hasPercent,
        dateNormalizedCount: 0,
        numberParsedCount: 0,
        currencySymbolsCleaned: 0,
        slashDashCleaned: 0,
        commasCleaned: 0,
        percentCleaned: 0,
        dateFormatsSeen: Array.from(formatsSeen),
        missingCount: 0,
        isCodePhoneOrYear: isProtectedCode,
        mode,
      };
      this.columnMeta[col] = meta;
      this.metaList[c] = meta;

      const trackCategories = mode === 'text' && !isProtectedCode;
      this.l1Accs[c] = {
        name: col,
        validCount: 0,
        missingCount: 0,
        numericCount: 0,
        sum: 0,
        mean: 0,
        m2: 0,
        min: Infinity,
        max: -Infinity,
        minDate: null,
        maxDate: null,
        freqMap: trackCategories ? new Map<string, number>() : null,
        catMeasureSums: trackCategories ? new Map<string, Record<string, number>>() : null,
        highCardinality: false,
      };

      if (mode === 'number') {
        this.numericColIndices.push(c);
      } else if (trackCategories) {
        this.categoryColIndices.push(c);
      }
    }
  }

  /**
   * Process one raw row given as an array aligned with `columns`.
   */
  processArrayRow(values: unknown[]): void {
    this.rawRowCount++;
    const colCount = this.colCount;

    let allEmpty = true;
    for (let c = 0; c < colCount; c++) {
      if (!isMissingValue(values[c])) {
        allEmpty = false;
        break;
      }
    }
    if (allEmpty) return;

    if (isSummaryValues(values, colCount)) {
      this.summaryRowsRemoved++;
      return;
    }

    // Build exact duplicate signature across full file on every device
    let signature = '';
    for (let c = 0; c < colCount; c++) {
      const v = values[c];
      const s = v === null || v === undefined ? '' : typeof v === 'string' ? v.trim() : String(v).trim();
      signature += c === 0 ? s : `\u0001${s}`;
    }

    if (this.seenKeys.has(signature)) {
      this.duplicateRowsRemoved++;
      return;
    }
    this.seenKeys.add(signature);

    const out: CleanedRow = {};
    const columns = this.columns;

    for (let c = 0; c < colCount; c++) {
      const col = columns[c];
      const rawVal = values[c];
      const meta = this.metaList[c];
      const l1 = this.l1Accs[c];

      if (isMissingValue(rawVal)) {
        out[col] = null;
        meta.missingCount++;
        l1.missingCount++;
        this.missingCellsTotal++;
        continue;
      }

      const mode = this.colModes[c];

      if (mode === 'date') {
        const strVal = typeof rawVal === 'string' ? rawVal.trim() : String(rawVal).trim();
        const parsed = parseDateText(strVal, true);
        if (parsed) {
          out[col] = parsed.isoFull;
          l1.validCount++;
          if (l1.minDate === null || parsed.isoDate < l1.minDate) l1.minDate = parsed.isoDate;
          if (l1.maxDate === null || parsed.isoDate > l1.maxDate) l1.maxDate = parsed.isoDate;
          if (strVal !== parsed.isoFull) {
            meta.dateNormalizedCount++;
            this.brokenValuesFixed++;
            this.dateFormatSets[c].add(parsed.formatTag);
          }
        } else {
          out[col] = null;
          meta.missingCount++;
          l1.missingCount++;
          this.missingCellsTotal++;
        }
      } else if (mode === 'number') {
        const parsed = parseNumericText(rawVal);
        if (parsed) {
          const v = parsed.value;
          out[col] = v;
          l1.validCount++;
          l1.numericCount++;
          l1.sum += v;
          if (v < l1.min) l1.min = v;
          if (v > l1.max) l1.max = v;
          // Welford's online algorithm for exact full-file mean & variance
          const delta = v - l1.mean;
          l1.mean += delta / l1.numericCount;
          l1.m2 += delta * (v - l1.mean);

          if (parsed.wasFormattedText) {
            meta.numberParsedCount++;
            if (parsed.hasCurrency) {
              meta.currencySymbolsCleaned++;
              if (!meta.hasPercent) meta.hasCurrency = true;
            }
            if (parsed.hasSlashDash) meta.slashDashCleaned++;
            if (parsed.hasCommas) meta.commasCleaned++;
            if (parsed.hasPercent) {
              meta.percentCleaned++;
              meta.hasPercent = true;
              meta.hasCurrency = false;
            }
            this.brokenValuesFixed++;
          }
        } else {
          out[col] = null;
          meta.missingCount++;
          l1.missingCount++;
          this.missingCellsTotal++;
        }
      } else {
        const strVal = typeof rawVal === 'string' ? rawVal.trim() : String(rawVal).trim();
        out[col] = strVal;
        l1.validCount++;

        if (l1.freqMap && !l1.highCardinality) {
          const prev = l1.freqMap.get(strVal);
          if (prev !== undefined) {
            l1.freqMap.set(strVal, prev + 1);
          } else if (l1.freqMap.size < LAYER1_MAX_TRACKED_CATEGORIES) {
            l1.freqMap.set(strVal, 1);
          } else {
            l1.highCardinality = true;
            l1.freqMap = null;
            l1.catMeasureSums = null;
          }
        }
      }
    }

    // Update Layer 1 category totals per numeric column (only for low-cardinality category columns)
    if (this.numericColIndices.length > 0 && this.categoryColIndices.length > 0) {
      for (let ci = 0; ci < this.categoryColIndices.length; ci++) {
        const catIdx = this.categoryColIndices[ci];
        const l1 = this.l1Accs[catIdx];
        if (!l1.catMeasureSums || l1.highCardinality) continue;
        const catVal = out[columns[catIdx]];
        if (typeof catVal !== 'string' || catVal === '') continue;

        let sums = l1.catMeasureSums.get(catVal);
        if (!sums) {
          if (l1.catMeasureSums.size >= LAYER1_MAX_MEASURE_SUM_CATEGORIES) {
            l1.catMeasureSums = null;
            continue;
          }
          sums = {};
          l1.catMeasureSums.set(catVal, sums);
        }

        for (let ni = 0; ni < this.numericColIndices.length; ni++) {
          const numColName = columns[this.numericColIndices[ni]];
          const numVal = out[numColName];
          if (typeof numVal === 'number') {
            sums[numColName] = (sums[numColName] ?? 0) + numVal;
          }
        }
      }
    }

    const rowIdx = this.cleanRowCount;
    this.cleanRowCount++;

    // Layer 2 row retention:
    // - Desktop: ALL clean rows, always.
    // - Mobile: ALL clean rows up to 30,000; above 30,000, stride-decimated spread across whole file.
    if (!this.isMobile) {
      this.detailRows.push(out);
    } else {
      this.lastCleanRow = out;
      this.lastCleanRowIdx = rowIdx;
      if (rowIdx % this.stride === 0) {
        this.detailRows.push(out);
        if (this.detailRows.length >= MOBILE_DETAIL_MAX_ROWS * 2) {
          this.stride *= 2;
          const compacted: CleanedRow[] = new Array(Math.ceil(this.detailRows.length / 2));
          let w = 0;
          for (let k = 0; k < this.detailRows.length; k += 2) {
            compacted[w++] = this.detailRows[k];
          }
          compacted.length = w;
          this.detailRows = compacted;
        }
      }
    }
  }

  /**
   * Process one raw row given as a keyed object.
   */
  processObjectRow(row: RawRow): void {
    const vals = new Array<unknown>(this.colCount);
    for (let c = 0; c < this.colCount; c++) {
      vals[c] = row[this.columns[c]];
    }
    this.processArrayRow(vals);
  }

  finalize(): CleaningResult {
    // Release duplicate signature set immediately to reclaim RAM
    this.seenKeys.clear();

    const columns = this.columns;
    const totalCells = this.cleanRowCount * this.colCount;

    for (let c = 0; c < this.colCount; c++) {
      this.metaList[c].dateFormatsSeen = Array.from(this.dateFormatSets[c]);
    }

    // Finalize Layer 1 exact full-file summary
    const layer1Columns: Record<string, Layer1ColumnStats> = {};
    for (let c = 0; c < this.colCount; c++) {
      const acc = this.l1Accs[c];
      const missingPct =
        this.cleanRowCount > 0 ? (acc.missingCount / this.cleanRowCount) * 100 : 0;

      const stats: Layer1ColumnStats = {
        name: acc.name,
        validCount: acc.validCount,
        missingCount: acc.missingCount,
        missingPct,
        numericCount: acc.numericCount,
      };

      if (acc.numericCount > 0) {
        stats.sum = acc.sum;
        stats.mean = acc.sum / acc.numericCount;
        stats.min = acc.min;
        stats.max = acc.max;
        stats.stdDev = Math.sqrt(Math.max(0, acc.m2 / acc.numericCount));
      }

      if (acc.minDate && acc.maxDate) {
        stats.minDate = acc.minDate;
        stats.maxDate = acc.maxDate;
      }

      if (acc.freqMap && !acc.highCardinality) {
        stats.uniqueCount = acc.freqMap.size;
        const denom = Math.max(1, this.cleanRowCount);
        const topCategories: Layer1CategoryTotal[] = Array.from(acc.freqMap.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 12)
          .map(([value, count]) => ({
            value,
            count,
            pct: (count / denom) * 100,
            totalsByMeasure: acc.catMeasureSums?.get(value),
          }));
        stats.topCategories = topCategories;
      }

      layer1Columns[acc.name] = stats;
    }

    const layer1: Layer1Summary = {
      rawRowCount: this.rawRowCount,
      cleanRowCount: this.cleanRowCount,
      summaryRowsRemoved: this.summaryRowsRemoved,
      duplicateRowsRemoved: this.duplicateRowsRemoved,
      brokenValuesFixed: this.brokenValuesFixed,
      missingCellsTotal: this.missingCellsTotal,
      totalCells,
      columns: layer1Columns,
    };

    // Finalize Layer 2 detail rows (mobile spread sample ONLY when isMobile && cleanRowCount > 30,000)
    let detailSampling: DetailSamplingInfo | undefined;
    if (this.isMobile && this.cleanRowCount > MOBILE_DETAIL_MAX_ROWS) {
      // Ensure the final clean row in the file is represented at the end of the spread pool
      if (
        this.lastCleanRow &&
        this.lastCleanRowIdx >= 0 &&
        this.lastCleanRowIdx % this.stride !== 0
      ) {
        this.detailRows.push(this.lastCleanRow);
      }
      this.detailRows = sampleSpreadEvenly(this.detailRows, MOBILE_DETAIL_MAX_ROWS);
      detailSampling = {
        totalRows: this.cleanRowCount,
        sampledRows: this.detailRows.length,
        device: 'mobile',
      };
    }

    // Build human-readable Cleaning Log using exact FULL-FILE Layer 1 counts on every device
    const cleaningLog: CleaningAction[] = [];

    if (detailSampling) {
      cleaningLog.push({
        id: 'clean-mobile-spread-sample',
        category: 'sampling',
        summary: formatMobileSamplingNotice(detailSampling.totalRows, detailSampling.sampledRows),
        detail: `Headline totals, averages, min/max, date range, duplicates, and missing counts are exact across all ${formatIndianNumber(detailSampling.totalRows)} rows. Charts, distributions, correlations, and exported rows on mobile use ${formatIndianNumber(detailSampling.sampledRows)} rows spread evenly across the full file.`,
        count: detailSampling.sampledRows,
      });
    }

    if (this.summaryRowsRemoved > 0) {
      cleaningLog.push({
        id: 'clean-summary-rows',
        category: 'summary_rows',
        summary: `Removed ${this.summaryRowsRemoved} summary ${this.summaryRowsRemoved === 1 ? 'row' : 'rows'} (Total / Subtotal)`,
        detail: `Dropped non-data total rows so sums, averages, and charts are not double-counted.`,
        count: this.summaryRowsRemoved,
      });
    }

    if (this.duplicateRowsRemoved > 0) {
      cleaningLog.push({
        id: 'clean-duplicates',
        category: 'duplicates',
        summary: `Removed ${this.duplicateRowsRemoved} exact duplicate ${this.duplicateRowsRemoved === 1 ? 'row' : 'rows'}`,
        detail: `Kept ${this.cleanRowCount.toLocaleString('en-IN')} unique rows out of ${this.rawRowCount.toLocaleString('en-IN')} original rows.`,
        count: this.duplicateRowsRemoved,
      });
    }

    const numberCleanedCols = columns.filter((c) => this.columnMeta[c].numberParsedCount > 0);
    if (numberCleanedCols.length > 0) {
      const totalNumFixed = numberCleanedCols.reduce(
        (s, c) => s + this.columnMeta[c].numberParsedCount,
        0
      );
      const cleanedParts: string[] = [];
      if (numberCleanedCols.some((c) => this.columnMeta[c].currencySymbolsCleaned > 0)) {
        cleanedParts.push('currency symbols (₹/Rs./INR)');
      }
      if (numberCleanedCols.some((c) => this.columnMeta[c].slashDashCleaned > 0)) {
        cleanedParts.push("'/-' endings");
      }
      if (numberCleanedCols.some((c) => this.columnMeta[c].commasCleaned > 0)) {
        cleanedParts.push('commas');
      }
      if (numberCleanedCols.some((c) => this.columnMeta[c].percentCleaned > 0)) {
        cleanedParts.push('% signs');
      }
      const detailWhat =
        cleanedParts.length > 0 ? cleanedParts.join(', ') : 'text number formatting';

      cleaningLog.push({
        id: 'clean-numbers',
        category: 'numbers',
        summary: `Converted ${totalNumFixed.toLocaleString('en-IN')} text-formatted values into real numbers`,
        detail: `Cleaned ${detailWhat} in ${numberCleanedCols.join(', ')}.`,
        count: totalNumFixed,
      });
    }

    const dateCleanedCols = columns.filter((c) => this.columnMeta[c].dateNormalizedCount > 0);
    if (dateCleanedCols.length > 0) {
      const totalDateFixed = dateCleanedCols.reduce(
        (s, c) => s + this.columnMeta[c].dateNormalizedCount,
        0
      );
      const formats = Array.from(
        new Set(dateCleanedCols.flatMap((c) => this.columnMeta[c].dateFormatsSeen))
      );
      cleaningLog.push({
        id: 'clean-dates',
        category: 'dates',
        summary: `Unified ${totalDateFixed.toLocaleString('en-IN')} date values into one standard calendar format`,
        detail: `Standardized ${formats.join(', ')} dates in ${dateCleanedCols.join(', ')}.`,
        count: totalDateFixed,
      });
    }

    const missingCols = columns.filter((c) => this.columnMeta[c].missingCount > 0);
    if (missingCols.length > 0) {
      const details = missingCols
        .slice(0, 4)
        .map((c) => `${c} (${this.columnMeta[c].missingCount})`)
        .join(', ');
      cleaningLog.push({
        id: 'clean-missing',
        category: 'missing',
        summary: `Found ${this.missingCellsTotal.toLocaleString('en-IN')} blank or missing cells across ${missingCols.length} ${missingCols.length === 1 ? 'column' : 'columns'}`,
        detail: `Left blank safely so averages are never distorted: ${details}${missingCols.length > 4 ? ', and others' : ''}.`,
        count: this.missingCellsTotal,
      });
    }

    return {
      cleanedRows: this.detailRows,
      rawRowCount: this.rawRowCount,
      cleanRowCount: this.cleanRowCount,
      summaryRowsRemoved: this.summaryRowsRemoved,
      duplicateRowsRemoved: this.duplicateRowsRemoved,
      brokenValuesFixed: this.brokenValuesFixed,
      missingCellsTotal: this.missingCellsTotal,
      totalCells,
      cleaningLog,
      columnMeta: this.columnMeta,
      layer1,
      detailSampling,
    };
  }
}

/**
 * Synchronous cleaning wrapper for in-memory ParsedDataset (used by tests, samples, and paste).
 * Uses the exact same single-pass StreamingCleaner engine.
 */
export function cleanDataset(
  dataset: ParsedDataset,
  options?: { isMobile?: boolean }
): CleaningResult {
  const { columns, rows } = dataset;
  const sniffCount = Math.min(rows.length, 2000);
  const sniffRows: unknown[][] = new Array(sniffCount);
  for (let i = 0; i < sniffCount; i++) {
    const r = rows[i];
    const arr = new Array<unknown>(columns.length);
    for (let c = 0; c < columns.length; c++) {
      arr[c] = r[columns[c]];
    }
    sniffRows[i] = arr;
  }

  const cleaner = new StreamingCleaner(columns, sniffRows, options);
  for (let i = 0; i < rows.length; i++) {
    cleaner.processObjectRow(rows[i]);
  }
  return cleaner.finalize();
}

/**
 * Compute quartiles & IQR outlier indices for a numeric column using typed-array sorting
 * for fast, low-memory execution on 100k+ rows.
 */
export function computeNumericStats(values: { rowIdx: number; val: number }[]) {
  const n = values.length;
  if (n === 0) return null;

  const nums = new Float64Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = values[i].val;
    nums[i] = v;
    sum += v;
  }
  nums.sort();

  const mean = sum / n;
  let sqDiffSum = 0;
  for (let i = 0; i < n; i++) {
    const d = nums[i] - mean;
    sqDiffSum += d * d;
  }
  const stdDev = Math.sqrt(sqDiffSum / n);

  const percentile = (p: number) => {
    const idx = (n - 1) * p;
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    if (lo === hi) return nums[lo];
    return nums[lo] + (nums[hi] - nums[lo]) * (idx - lo);
  };

  const q1 = percentile(0.25);
  const median = percentile(0.5);
  const q3 = percentile(0.75);
  const iqr = q3 - q1;

  // Use generous 2.2 * IQR fence so normal business variation isn't over-flagged
  const lowerFence = q1 - 2.2 * iqr;
  const upperFence = q3 + 2.2 * iqr;

  const outlierIndices: number[] = [];
  if (iqr > 0 && n >= 12) {
    for (let i = 0; i < n; i++) {
      const v = values[i].val;
      if (v < lowerFence || v > upperFence) {
        outlierIndices.push(values[i].rowIdx);
      }
    }
  }

  return {
    min: nums[0],
    max: nums[n - 1],
    sum,
    mean,
    median,
    stdDev,
    q1,
    q3,
    outlierIndices,
  };
}
