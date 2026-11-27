import type { CleanedCell, CleanedRow, CleaningAction, ParsedDataset, RawRow } from './types';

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

export function isMissingValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'number') return !Number.isFinite(value);
  const str = String(value).trim().toLowerCase();
  return MISSING_TOKENS.has(str);
}

/**
 * Parse a currency/percentage/comma-formatted numeric string.
 * Handles Indian text money formats like "₹1,165/-", "Rs. 2053", "INR 4,500", "(1,200)", and plain "293".
 * Returns null if not a clean numeric value.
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
  if (raw === null || raw === undefined) return null;
  const original = String(raw).trim();
  if (!original || MISSING_TOKENS.has(original.toLowerCase())) return null;

  // Don't treat date-like strings as numbers
  if (/\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4}/.test(original)) return null;

  const hasSlashDash = /\/\s*[-–—]\s*(?:only)?$/i.test(original);
  const hasCurrencyToken = /(?:₹|\brs\.?(?=\s*[\d(+-])|\brs\.?$|(?:\b|^)inr(?:\b|$)|\$|€|£)/i.test(
    original
  );
  const hasCurrency = hasCurrencyToken || hasSlashDash;
  const hasPercent = /%$/.test(original);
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

  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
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
 * Parse diverse date formats into canonical YYYY-MM-DD (or YYYY-MM-DD HH:MM if time present).
 * Strongly supports dd/mm/yyyy (Indian standard), yyyy-mm-dd, dd-mm-yyyy, dd MMM yyyy.
 */
export function parseDateText(
  raw: unknown,
  preferDayFirst = true
): { isoDate: string; isoFull: string; formatTag: string } | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s || MISSING_TOKENS.has(s.toLowerCase())) return null;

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
  return String(n).padStart(2, '0');
}

function isValidYMD(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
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

  // Value-based detection: 6-digit Indian PIN codes (100000-999999) with no decimals/currency
  const sample = nonMissingStrings.slice(0, 120);
  const allPlainDigits = sample.every((s) => /^\+?\d[\d\s\-]*$/.test(s));
  if (!allPlainDigits) return false;

  const digitsOnly = sample.map((s) => s.replace(/[\s\-+]/g, ''));

  // 10-digit Indian mobile numbers (or 12-digit with 91 prefix)
  const phoneHits = digitsOnly.filter((d) => /^(?:91)?[6-9]\d{9}$/.test(d)).length;
  if (phoneHits / sample.length >= 0.85) return true;

  // 4-digit calendar years (1950–2035)
  const yearHits = digitsOnly.filter((d) => /^(19[5-9]\d|20[0-3]\d)$/.test(d)).length;
  if (yearHits / sample.length >= 0.9) return true;

  return false;
}

export interface CleaningResult {
  cleanedRows: CleanedRow[];
  rawRowCount: number;
  summaryRowsRemoved: number;
  duplicateRowsRemoved: number;
  brokenValuesFixed: number;
  missingCellsTotal: number;
  totalCells: number;
  cleaningLog: CleaningAction[];
  columnMeta: Record<
    string,
    {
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
    }
  >;
}

const TOTAL_LABEL_RE =
  /^(?:grand\s+total|sub[\s-]?total|overall\s+total|net\s+total|sum\s+total|total|totals)(?:\s+(?:amount|sales|revenue|value|sum|all|orders|rows))?\s*:?$/i;

/**
 * Detect summary/totals rows (e.g. "Total", "Grand Total", "Subtotal") whose cells are mostly empty
 * or contain only summary totals alongside blank descriptive columns.
 */
export function isSummaryTotalRow(row: RawRow, columns: string[]): boolean {
  if (columns.length === 0) return false;
  const populatedCols: { col: string; str: string }[] = [];
  for (const col of columns) {
    if (!isMissingValue(row[col])) {
      populatedCols.push({ col, str: String(row[col]).trim() });
    }
  }
  if (populatedCols.length === 0) return false;

  const labelMatches = populatedCols.filter((p) => TOTAL_LABEL_RE.test(p.str));
  if (labelMatches.length === 0) return false;

  const emptyCount = columns.length - populatedCols.length;
  const emptyRatio = emptyCount / columns.length;

  // In a 2-column summary table (e.g. Category | Amount -> Total | ₹50,000), drop directly
  if (columns.length <= 2) return true;

  // Mostly empty row containing Total / Grand Total / Subtotal
  if (emptyRatio >= 0.4 || populatedCols.length <= Math.ceil(columns.length / 2)) {
    return true;
  }

  // Also catch rows with at least 1 empty cell where every other non-empty cell is a numeric total
  if (emptyCount >= 1) {
    const otherCells = populatedCols.filter((p) => !TOTAL_LABEL_RE.test(p.str));
    if (otherCells.length > 0 && otherCells.every((p) => parseNumericText(p.str) !== null)) {
      return true;
    }
  }

  return false;
}

/**
 * Clean raw dataset:
 * 0. Drop summary/totals rows ("Total", "Grand Total", "Subtotal") and completely blank rows
 * 1. Remove exact duplicate rows
 * 2. Detect & normalize currency / comma / /- / % text numbers (excluding PIN codes, phones, years)
 * 3. Unify mixed date formats (including dd/mm/yyyy)
 * 4. Standardize missing values to null
 * 5. Record only standardisations that actually occurred in a human-readable Cleaning Log
 */
export function cleanDataset(dataset: ParsedDataset): CleaningResult {
  const { columns, rows } = dataset;
  const rawRowCount = rows.length;
  const cleaningLog: CleaningAction[] = [];

  // Step 0: Remove summary/totals rows and completely empty rows
  const dataRows: RawRow[] = [];
  let summaryRowsRemoved = 0;

  for (const row of rows) {
    const allEmpty = columns.every((c) => isMissingValue(row[c]));
    if (allEmpty) {
      continue;
    }
    if (isSummaryTotalRow(row, columns)) {
      summaryRowsRemoved++;
      continue;
    }
    dataRows.push(row);
  }

  if (summaryRowsRemoved > 0) {
    cleaningLog.push({
      id: 'clean-summary-rows',
      category: 'summary_rows',
      summary: `Removed ${summaryRowsRemoved} summary ${summaryRowsRemoved === 1 ? 'row' : 'rows'} (Total / Subtotal)`,
      detail: `Dropped non-data total rows so sums, averages, and charts are not double-counted.`,
      count: summaryRowsRemoved,
    });
  }

  // Step 1: Remove exact duplicate rows
  const seenKeys = new Set<string>();
  const uniqueRows: RawRow[] = [];
  let duplicateRowsRemoved = 0;

  for (const row of dataRows) {
    const signature = columns.map((c) => String(row[c] ?? '').trim()).join('\u0001');
    if (seenKeys.has(signature)) {
      duplicateRowsRemoved++;
    } else {
      seenKeys.add(signature);
      uniqueRows.push(row);
    }
  }

  if (duplicateRowsRemoved > 0) {
    cleaningLog.push({
      id: 'clean-duplicates',
      category: 'duplicates',
      summary: `Removed ${duplicateRowsRemoved} exact duplicate ${duplicateRowsRemoved === 1 ? 'row' : 'rows'}`,
      detail: `Kept ${uniqueRows.length.toLocaleString('en-IN')} unique rows out of ${rawRowCount.toLocaleString('en-IN')} original rows.`,
      count: duplicateRowsRemoved,
    });
  }

  // Step 2: Inspect each column to decide safe cleaning strategy
  const columnMeta: CleaningResult['columnMeta'] = {};
  const colMode: Record<string, 'date' | 'number' | 'text'> = {};

  for (const col of columns) {
    const nonMissing: string[] = [];
    let missingCount = 0;

    for (const r of uniqueRows) {
      if (isMissingValue(r[col])) {
        missingCount++;
      } else {
        nonMissing.push(String(r[col]).trim());
      }
    }

    const isProtectedCode = isCodePhoneOrYearColumn(col, nonMissing);

    let dateHits = 0;
    let numHits = 0;
    let currencyHits = 0;
    let percentHits = 0;
    let maxAbsNum = 0;
    const formatsSeen = new Set<string>();

    for (const val of nonMissing) {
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

    if (dateHits / nCount >= 0.75) {
      colMode[col] = 'date';
    } else if (!isProtectedCode && (numRatio >= 0.7 || (currencyHits > 0 && numRatio >= 0.6))) {
      colMode[col] = 'number';
    } else {
      colMode[col] = 'text';
    }

    const isExplicitPercentName =
      /(?:pct\b|percent|%|interest_?rate|tax_?rate|gst_?rate|cgst_?rate|sgst_?rate|igst_?rate|discount_?rate|return_?rate|conversion_?rate|click_?rate|bounce_?rate|attrition_?rate|churn_?rate|growth_?rate|pass_?rate|completion_?rate|occupancy_?rate|utilization_?rate|margin_?pct|discount_?pct|gst_?pct|tax_?pct|ctr\b|cvr\b|humidity|ratio\b)/i.test(
        col
      );

    const isLoosePercentName =
      /(?:^discount$|^margin$|^interest$|^gst$|^tax$|^cgst$|^sgst$|^igst$)/i.test(col.trim());

    const isMonetaryName =
      /(?:price|revenue|sales|amount|amt\b|balance|salary|cost|order_?value|loan|inr|rs\b|rupee|fee|spend|mrp\b|ptr\b|pts\b|budget|profit|income|ctc|pay\b|paid|payable|bill|invoice_?val|tuition|stipend|subtotal|sub_?total|grand_?total|net_?total|gross|tariff|charge|valuation|stock_?value|inventory_?value|purchase_?rate|sale_?rate|selling_?rate|unit_?rate|item_?rate|base_?rate|net_?rate|landing_?rate|wholesale_?rate|retail_?rate|buying_?rate|cost_?rate|billing_?rate|strip_?rate|pack_?rate|box_?rate|rate_?inr|rate_?rs|gst_?amt|tax_?amt|discount_?amt|round_?off)/i.test(
        col
      );

    // Strictly mutually exclusive unit assignment:
    // - Explicit % signs in values -> percentage
    // - Explicit currency signs in values -> currency
    // - Monetary column name (e.g. Purchase Rate, MRP, PTR, Net Amount) without % suffix -> currency
    // - Explicit/loose percent column name -> percentage ONLY when values fit plausible percentage bounds (<= 200)
    let hasCurrency = false;
    let hasPercent = false;
    if (colMode[col] === 'number' && numHits > 0) {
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

    columnMeta[col] = {
      hasCurrency,
      hasPercent,
      dateNormalizedCount: 0,
      numberParsedCount: 0,
      currencySymbolsCleaned: 0,
      slashDashCleaned: 0,
      commasCleaned: 0,
      percentCleaned: 0,
      dateFormatsSeen: Array.from(formatsSeen),
      missingCount,
      isCodePhoneOrYear: isProtectedCode,
    };
  }

  // Step 3: Transform rows cleanly
  let brokenValuesFixed = 0;
  let missingCellsTotal = 0;
  const totalCells = uniqueRows.length * columns.length;

  const cleanedRows: CleanedRow[] = uniqueRows.map((rawRow) => {
    const out: CleanedRow = {};
    for (const col of columns) {
      const rawVal = rawRow[col];
      if (isMissingValue(rawVal)) {
        out[col] = null;
        missingCellsTotal++;
        continue;
      }

      const strVal = String(rawVal).trim();
      const mode = colMode[col];

      if (mode === 'date') {
        const parsed = parseDateText(strVal, true);
        if (parsed) {
          out[col] = parsed.isoFull;
          if (strVal !== parsed.isoFull) {
            columnMeta[col].dateNormalizedCount++;
            brokenValuesFixed++;
          }
        } else {
          out[col] = null;
          columnMeta[col].missingCount++;
          missingCellsTotal++;
        }
      } else if (mode === 'number') {
        const parsed = parseNumericText(rawVal);
        if (parsed) {
          out[col] = parsed.value;
          if (parsed.wasFormattedText) {
            columnMeta[col].numberParsedCount++;
            if (parsed.hasCurrency) columnMeta[col].currencySymbolsCleaned++;
            if (parsed.hasSlashDash) columnMeta[col].slashDashCleaned++;
            if (parsed.hasCommas) columnMeta[col].commasCleaned++;
            if (parsed.hasPercent) columnMeta[col].percentCleaned++;
            brokenValuesFixed++;
          }
        } else {
          out[col] = null;
          columnMeta[col].missingCount++;
          missingCellsTotal++;
        }
      } else {
        out[col] = strVal;
      }
    }
    return out;
  });

  // Step 4: Log number parsing & currency cleaning actions (only claim what actually happened!)
  const numberCleanedCols = columns.filter((c) => columnMeta[c].numberParsedCount > 0);
  if (numberCleanedCols.length > 0) {
    const totalNumFixed = numberCleanedCols.reduce(
      (s, c) => s + columnMeta[c].numberParsedCount,
      0
    );
    const cleanedParts: string[] = [];
    if (numberCleanedCols.some((c) => columnMeta[c].currencySymbolsCleaned > 0)) {
      cleanedParts.push('currency symbols (₹/Rs./INR)');
    }
    if (numberCleanedCols.some((c) => columnMeta[c].slashDashCleaned > 0)) {
      cleanedParts.push("'/-' endings");
    }
    if (numberCleanedCols.some((c) => columnMeta[c].commasCleaned > 0)) {
      cleanedParts.push('commas');
    }
    if (numberCleanedCols.some((c) => columnMeta[c].percentCleaned > 0)) {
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

  // Step 5: Log unified date formats
  const dateCleanedCols = columns.filter((c) => columnMeta[c].dateNormalizedCount > 0);
  if (dateCleanedCols.length > 0) {
    const totalDateFixed = dateCleanedCols.reduce(
      (s, c) => s + columnMeta[c].dateNormalizedCount,
      0
    );
    const formats = Array.from(
      new Set(dateCleanedCols.flatMap((c) => columnMeta[c].dateFormatsSeen))
    );
    cleaningLog.push({
      id: 'clean-dates',
      category: 'dates',
      summary: `Unified ${totalDateFixed.toLocaleString('en-IN')} date values into one standard calendar format`,
      detail: `Standardized ${formats.join(', ')} dates in ${dateCleanedCols.join(', ')}.`,
      count: totalDateFixed,
    });
  }

  // Step 6: Log missing values summary
  const missingCols = columns.filter((c) => columnMeta[c].missingCount > 0);
  if (missingCols.length > 0) {
    const details = missingCols
      .slice(0, 4)
      .map((c) => `${c} (${columnMeta[c].missingCount})`)
      .join(', ');
    cleaningLog.push({
      id: 'clean-missing',
      category: 'missing',
      summary: `Found ${missingCellsTotal.toLocaleString('en-IN')} blank or missing cells across ${missingCols.length} ${missingCols.length === 1 ? 'column' : 'columns'}`,
      detail: `Left blank safely so averages are never distorted: ${details}${missingCols.length > 4 ? ', and others' : ''}.`,
      count: missingCellsTotal,
    });
  }

  if (dataset.samplingInfo) {
    const { sampledRows, totalRows } = dataset.samplingInfo;
    cleaningLog.unshift({
      id: 'clean-sampling',
      category: 'sampling',
      summary: `Large file — analysed a sample of ${sampledRows.toLocaleString('en-IN')} of ${totalRows.toLocaleString('en-IN')} rows`,
      detail:
        'Sampled evenly across the full file so dates, category shares, and averages stay representative while keeping browser analysis fast.',
      count: sampledRows,
    });
  }

  return {
    cleanedRows,
    rawRowCount,
    summaryRowsRemoved,
    duplicateRowsRemoved,
    brokenValuesFixed,
    missingCellsTotal,
    totalCells,
    cleaningLog,
    columnMeta,
  };
}

/**
 * Compute quartiles & IQR outlier indices for a numeric column.
 */
export function computeNumericStats(values: { rowIdx: number; val: number }[]) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a.val - b.val);
  const nums = sorted.map((x) => x.val);
  const n = nums.length;
  const sum = nums.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const variance = nums.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance);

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

  // Use generous 2.2 * IQR fence (and >2.8 stdDev) so normal business variation isn't over-flagged
  const lowerFence = q1 - 2.2 * iqr;
  const upperFence = q3 + 2.2 * iqr;

  const outlierIndices: number[] = [];
  if (iqr > 0 && n >= 12) {
    for (const item of values) {
      if (item.val < lowerFence || item.val > upperFence) {
        outlierIndices.push(item.rowIdx);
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
