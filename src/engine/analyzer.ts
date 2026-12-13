import {
  cleanDataset,
  extractFastIsoDate,
  parseDateText,
  StreamingCleaner,
} from './cleaner';
import type { CleaningResult } from './cleaner';
import { classifyColumns, getRowNumber } from './classifier';
import {
  computeNiceStep,
  formatAxisCompact,
  formatIndianNumber,
  formatMeasure,
  formatMonthYear,
  formatPercent,
  formatShortDate,
} from './formatters';
import {
  parseUploadedFile,
  sniffCsvFile,
  streamCsvFileChunks,
} from './parsers';
import {
  detectMobileDevice,
  FriendlyFileError,
  isMemoryError,
  MEMORY_SAFETY_ERROR_MESSAGE,
} from './uploadLimits';
import type {
  AnalysisProgress,
  AnalysisReport,
  AnomalyAlert,
  ChartDataPoint,
  ChartSpec,
  CleanedRow,
  ColumnProfile,
  ColumnType,
  CorrelationPair,
  DetailSamplingInfo,
  HealthIssue,
  HealthScore,
  HealthScoreBreakdownItem,
  TopProductsRanking,
  IndustryType,
  KeyInsight,
  ManagerQuestion,
  MoneyColumnTotal,
  ParsedDataset,
  PeriodComparison,
  PrimaryMetricSummary,
} from './types';

/**
 * Automatically detect industry from column names — never ask the user.
 */
export function detectIndustry(columns: string[]): {
  industry: IndustryType;
  confidence: number;
  entityNoun: string;
} {
  const joined = columns.map((c) => c.toLowerCase()).join(' ');

  const scores: Record<IndustryType, number> = {
    'E-Commerce': 0,
    'Food Delivery': 0,
    Banking: 0,
    Weather: 0,
    Education: 0,
    'HR & People': 0,
    Healthcare: 0,
    Marketing: 0,
    'General Business': 1,
  };

  // E-Commerce keywords
  const ecomKw = ['product', 'brand', 'category', 'sku', 'discount', 'return', 'cart', 'price', 'quantity', 'order_id', 'shipping', 'revenue', 'sales'];
  for (const kw of ecomKw) {
    if (joined.includes(kw)) {
      scores['E-Commerce'] +=
        kw === 'product' || kw === 'brand' || kw === 'return' || kw === 'sku' || kw === 'order_id'
          ? 3
          : 1.5;
    }
  }

  // Food Delivery keywords
  const foodKw = ['restaurant', 'cuisine', 'delivery_min', 'delivery_time', 'dish', 'kitchen', 'distance_km', 'rider', 'city_area', 'dietary_type', 'order_value'];
  for (const kw of foodKw) {
    if (joined.includes(kw)) {
      scores['Food Delivery'] += kw === 'restaurant' || kw === 'cuisine' || kw === 'delivery_min' ? 4 : 2;
    }
  }

  // Banking keywords
  const bankKw = ['account_type', 'balance', 'loan', 'interest', 'credit_tier', 'branch', 'transaction_type', 'transaction_amount', 'customer_id', 'deposit', 'emi'];
  for (const kw of bankKw) {
    if (joined.includes(kw)) {
      scores['Banking'] += kw === 'account_type' || kw === 'loan' || kw === 'balance' || kw === 'branch' ? 3.5 : 2;
    }
  }

  // Weather / Climate keywords
  const weatherKw = ['temp', 'temperature', 'humidity', 'rainfall', 'precipitation', 'wind', 'pressure', 'aqi', 'weather', 'dew_point', 'uv_index', 'visibility', 'condition'];
  for (const kw of weatherKw) {
    if (joined.includes(kw)) {
      scores['Weather'] += kw === 'temperature' || kw === 'temp' || kw === 'humidity' || kw === 'rainfall' || kw === 'weather' ? 4 : 2.5;
    }
  }

  // Education keywords
  const eduKw = ['student', 'grade', 'marks', 'gpa', 'cgpa', 'attendance', 'course', 'subject', 'exam', 'semester', 'roll_no', 'school', 'class'];
  for (const kw of eduKw) {
    if (joined.includes(kw)) {
      scores['Education'] += kw === 'student' || kw === 'grade' || kw === 'marks' || kw === 'gpa' || kw === 'attendance' ? 4 : 2;
    }
  }

  // HR & People keywords
  const hrKw = ['employee', 'emp_id', 'department', 'salary', 'ctc', 'joining_date', 'hire_date', 'designation', 'performance', 'attrition', 'tenure', 'manager', 'appraisal'];
  for (const kw of hrKw) {
    if (joined.includes(kw)) {
      scores['HR & People'] += kw === 'employee' || kw === 'emp_id' || kw === 'salary' || kw === 'joining_date' || kw === 'attrition' ? 4 : 2.5;
    }
  }

  // Healthcare / Clinic keywords
  const healthKw = ['patient', 'diagnosis', 'doctor', 'clinic', 'hospital', 'treatment', 'symptom', 'blood_pressure', 'bmi', 'heart_rate', 'prescription', 'ward', 'visit_date', 'consultation'];
  for (const kw of healthKw) {
    if (joined.includes(kw)) {
      scores['Healthcare'] += kw === 'patient' || kw === 'diagnosis' || kw === 'doctor' || kw === 'clinic' || kw === 'hospital' ? 4 : 2.5;
    }
  }

  // Marketing keywords
  const mktKw = ['campaign', 'impressions', 'clicks', 'ctr', 'cpc', 'cpm', 'roas', 'conversions', 'leads', 'ad_spend', 'channel', 'utm', 'bounce_rate'];
  for (const kw of mktKw) {
    if (joined.includes(kw)) {
      scores['Marketing'] += kw === 'campaign' || kw === 'impressions' || kw === 'clicks' || kw === 'roas' || kw === 'conversions' ? 4 : 2.5;
    }
  }

  let best: IndustryType = 'General Business';
  let bestScore = scores['General Business'];
  for (const [ind, sc] of Object.entries(scores) as [IndustryType, number][]) {
    if (sc > bestScore) {
      bestScore = sc;
      best = ind;
    }
  }

  const confidence = best === 'General Business' ? 70 : Math.min(99, Math.round(62 + bestScore * 2.6));
  const entityNoun =
    best === 'Banking'
      ? 'transactions'
      : best === 'E-Commerce' || best === 'Food Delivery'
        ? 'orders'
        : best === 'Weather'
          ? 'readings'
          : best === 'Education'
            ? 'students'
            : best === 'HR & People'
              ? 'employees'
              : best === 'Healthcare'
                ? 'visits'
                : best === 'Marketing'
                  ? 'campaigns'
                  : 'records';

  return { industry: best, confidence, entityNoun };
}

/**
 * Measures like temperature, humidity, ratings, percentages, scores, and rates
 * should ALWAYS be averaged across time/groups — NEVER summed.
 */
export function isAverageOnlyMeasure(col: ColumnProfile | null): boolean {
  if (!col) return false;
  if (col.isPercentage) return true;
  const name = col.name.toLowerCase();
  if (/(?:^avg_|_avg$|average|mean|cpc\b|cpm\b|cpl\b|roas\b|ctr\b|cvr\b)/i.test(name)) {
    return true;
  }
  if (col.isCurrency) return false;
  return /(?:temp|temperature|humidity|wind|pressure|aqi|uv_?index|dew_?point|rating|score|satisfaction|csat|nps|gpa|cgpa|marks|age|bmi|heart_?rate|blood_?pressure|\bbp\b|glucose|cholesterol|pulse|oxygen|spo2|pct|percent|rate|ratio|margin|discount|interest|duration|latency|minutes|mins|seconds|hours|speed|distance|index|density)/i.test(
    name
  );
}

/**
 * Strictly returns a parsed monetary column (isCurrency === true).
 * Revenue/sales questions MUST use this and never silently fall back to quantity or other non-money fields.
 * When multiple money columns exist (e.g. paid_amount, total_amount, net_amount), ALWAYS prefer NET columns first.
 */
function pickMoneyMeasure(columns: ColumnProfile[], industry: IndustryType): ColumnProfile | null {
  const moneyCandidates = columns.filter(
    (c) =>
      !c.skipped &&
      (c.type === 'Continuous' || c.type === 'Discrete') &&
      c.isCurrency &&
      c.sum !== undefined
  );
  if (moneyCandidates.length === 0) return null;

  // 1. Always prefer NET money columns first (e.g. net_amount, net_total, net_sales, net_bill, net_payable)
  const netPatterns = [
    /(?:^|[\s_-])net[\s_-]*(?:amount|amt|total|sales|revenue|value|bill|payable|price|invoice|proceeds)\b/i,
    /(?:^|[\s_-])net(?:$|[\s_-])/i,
  ];
  for (const pat of netPatterns) {
    const netMatch = moneyCandidates.find(
      (c) => pat.test(c.name) && !/(?:weight|qty|quantity|tax|gst|discount|margin|pct|percent)/i.test(c.name)
    );
    if (netMatch) return netMatch;
  }

  // Separate primary billing/sales totals from secondary component columns (paid, due, tax, discount, round-off)
  const isSecondaryMoneyCol = (name: string) =>
    /(?:paid|due|pending|discount|tax|gst|cgst|sgst|igst|cess|round_?off|refund|freight|shipping|delivery_?fee|tip)/i.test(
      name
    );
  const coreCandidates = moneyCandidates.filter((c) => !isSecondaryMoneyCol(c.name));
  const searchPool = coreCandidates.length > 0 ? coreCandidates : moneyCandidates;

  const priorityPatterns =
    industry === 'Banking'
      ? [/transaction_?amount/i, /balance/i, /loan/i, /amount/i]
      : industry === 'Food Delivery'
        ? [/order_?value/i, /bill_?amount/i, /total_?amount/i, /amount/i, /total/i, /price/i]
        : [
            /grand[\s_-]*total/i,
            /invoice[\s_-]*amount/i,
            /bill[\s_-]*amount/i,
            /revenue/i,
            /sales/i,
            /order[\s_-]*value/i,
            /total[\s_-]*amount/i,
            /gross[\s_-]*amount/i,
            /payable/i,
            /amount/i,
            /price/i,
            /salary/i,
            /spend/i,
            /cost/i,
            /bill/i,
          ];

  for (const pat of priorityPatterns) {
    const match = searchPool.find((c) => pat.test(c.name));
    if (match) return match;
  }
  return searchPool[0] ?? moneyCandidates[0];
}

function buildMoneySummary(
  columns: ColumnProfile[],
  primaryMoney: ColumnProfile | null
): MoneyColumnTotal[] {
  const moneyCols = columns.filter(
    (c) =>
      !c.skipped &&
      (c.type === 'Continuous' || c.type === 'Discrete') &&
      c.isCurrency &&
      c.sum !== undefined &&
      c.mean !== undefined
  );

  const ordered = primaryMoney
    ? [primaryMoney, ...moneyCols.filter((c) => c.name !== primaryMoney.name)]
    : moneyCols;

  return ordered.map((col) => ({
    columnName: col.name,
    label: col.label,
    total: col.sum!,
    formattedTotal: formatMeasure(col.sum!, { isCurrency: true, compact: true }),
    formattedExactTotal: formatMeasure(col.sum!, { isCurrency: true, compact: false }),
    mean: col.mean!,
    formattedMean: formatMeasure(col.mean!, { isCurrency: true, compact: false }),
    validCount: col.validCount,
    isPrimary: primaryMoney !== null && col.name === primaryMoney.name,
  }));
}

function pickPrimaryMeasure(columns: ColumnProfile[], industry: IndustryType): ColumnProfile | null {
  const money = pickMoneyMeasure(columns, industry);
  if (money && industry !== 'Weather') return money;

  const candidates = columns.filter(
    (c) => !c.skipped && (c.type === 'Continuous' || c.type === 'Discrete') && c.sum !== undefined
  );
  if (candidates.length === 0) return null;

  const priorityPatterns =
    industry === 'Weather'
      ? [/temp/i, /humidity/i, /rain|precip/i, /aqi/i, /wind/i]
      : industry === 'Education'
        ? [/score|marks|gpa|cgpa|percentage/i, /attendance/i]
        : industry === 'HR & People'
          ? [/salary|ctc|pay/i, /rating|score|tenure/i]
          : industry === 'Healthcare'
            ? [/bill|fee|cost|amount/i, /bmi|glucose|pressure|age/i]
            : industry === 'Marketing'
              ? [/revenue|spend|cost/i, /conversions|clicks|impressions|roas|ctr/i]
              : [/revenue/i, /sales/i, /amount/i, /price/i, /order_?value/i, /total/i];

  for (const pat of priorityPatterns) {
    const match = candidates.find((c) => pat.test(c.name));
    if (match) return match;
  }

  const continuousCol = candidates.find((c) => c.type === 'Continuous');
  return continuousCol ?? candidates[0];
}

const NON_ACTIVITY_DATE_RE =
  /(?:expir|exp_?dt|exp_?date|^exp$|mfg|manuf|manufactur|prod_?date|dob\b|birth|born|due_?date|due_?dt|maturity|valid_?(?:till|upto|until|thru)|warranty|renewal|next_?review|follow_?up|retire|anniversary|license_?exp|shelf_?life)/i;

const EXPLICIT_ACTIVITY_DATE_RE =
  /(?:bill|invoice|order|sale|purchase|txn|trans|transaction|payment|reading|visit|booking|dispatch|delivery|ship|created|posted|entry|log|event|recorded)_?date|^date$|timestamp|datetime/i;

/**
 * Exclude expiry, due, manufacturing, birth, warranty, or unnamed future reference dates
 * from activity trends, spike-day detection, and period comparisons.
 */
export function isNonActivityDateColumn(col: ColumnProfile): boolean {
  if (NON_ACTIVITY_DATE_RE.test(col.name)) return true;

  // If the column doesn't explicitly look like an activity date and its earliest date is >90 days in the future,
  // it is a future reference/expiry/maturity date rather than historical activity.
  if (!EXPLICIT_ACTIVITY_DATE_RE.test(col.name) && col.minDate) {
    const minMs = Date.parse(col.minDate);
    const futureCutoffMs = Date.now() + 90 * 24 * 60 * 60 * 1000;
    if (Number.isFinite(minMs) && minMs > futureCutoffMs) {
      return true;
    }
  }
  return false;
}

function pickPrimaryDate(columns: ColumnProfile[]): ColumnProfile | null {
  const candidates = columns.filter(
    (c) => !c.skipped && c.type === 'Date/Time' && c.minDate && !isNonActivityDateColumn(c)
  );
  if (candidates.length === 0) return null;

  const explicit = candidates.find((c) => EXPLICIT_ACTIVITY_DATE_RE.test(c.name));
  return explicit ?? candidates[0];
}

function fastIsoDate(raw: unknown): string | null {
  return extractFastIsoDate(raw) ?? parseDateText(raw, true)?.isoDate ?? null;
}

function pearsonFromRows(
  rows: CleanedRow[],
  colA: string,
  colB: string
): { r: number | null; n: number } {
  let n = 0;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const vx = getRowNumber(r, colA);
    if (vx === null) continue;
    const vy = getRowNumber(r, colB);
    if (vy === null) continue;
    n++;
    sumX += vx;
    sumY += vy;
  }
  if (n < 10) return { r: null, n };
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const vx = getRowNumber(r, colA);
    if (vx === null) continue;
    const vy = getRowNumber(r, colB);
    if (vy === null) continue;
    const dx = vx - meanX;
    const dy = vy - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den === 0) return { r: null, n };
  return { r: num / den, n };
}

function extractSortedNumbers(rows: CleanedRow[], colName: string): number[] {
  let count = 0;
  for (let i = 0; i < rows.length; i++) {
    if (getRowNumber(rows[i], colName) !== null) count++;
  }
  if (count === 0) return [];
  const arr = new Float64Array(count);
  let w = 0;
  for (let i = 0; i < rows.length; i++) {
    const v = getRowNumber(rows[i], colName);
    if (v !== null) arr[w++] = v;
  }
  arr.sort();
  return Array.from(arr);
}

function pearsonR(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 10) return null;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den === 0) return null;
  return num / den;
}

function computeHealthScore(
  cleaning: ReturnType<typeof cleanDataset>,
  profiles: ColumnProfile[]
): HealthScore {
  const completenessPct =
    cleaning.totalCells > 0
      ? ((cleaning.totalCells - cleaning.missingCellsTotal) / cleaning.totalCells) * 100
      : 100;

  const missingPct = 100 - completenessPct;
  const dupPct =
    cleaning.rawRowCount > 0 ? (cleaning.duplicateRowsRemoved / cleaning.rawRowCount) * 100 : 0;
  const brokenPct =
    cleaning.totalCells > 0 ? (cleaning.brokenValuesFixed / cleaning.totalCells) * 100 : 0;
  const outlierTotal = profiles
    .filter((c) => !c.skipped)
    .reduce((sum, c) => sum + c.outlierCount, 0);
  const skippedCount = profiles.filter((c) => c.skipped).length;

  // Deterministic penalty formula out of 100
  const missingPenalty = Math.min(35, missingPct * 2.8);
  const dupPenalty = Math.min(18, dupPct * 2.2);
  const brokenPenalty = Math.min(14, brokenPct * 0.45);
  const outlierPenalty = Math.min(10, (outlierTotal / Math.max(1, cleaning.cleanedRows.length)) * 120);
  const skippedPenalty = Math.min(12, skippedCount * 4);

  const rawScore = 100 - missingPenalty - dupPenalty - brokenPenalty - outlierPenalty - skippedPenalty;
  const floorApplied = rawScore < 18;
  const score = Math.max(
    18,
    Math.min(100, Math.round(rawScore))
  );

  const round1 = (n: number) => Math.round(n * 10) / 10;
  const breakdown: HealthScoreBreakdownItem[] = [
    {
      key: 'missing',
      label: 'Blank cells',
      penalty: round1(missingPenalty),
      detail:
        cleaning.missingCellsTotal > 0
          ? `${formatIndianNumber(cleaning.missingCellsTotal)} blank cells — ${formatPercent(missingPct)} of all cells`
          : 'No blank cells in the file',
    },
    {
      key: 'duplicates',
      label: 'Duplicate rows',
      penalty: round1(dupPenalty),
      detail:
        cleaning.duplicateRowsRemoved > 0
          ? `${formatIndianNumber(cleaning.duplicateRowsRemoved)} duplicate rows removed — ${formatPercent(dupPct)} of all rows`
          : 'No duplicate rows in the file',
    },
    {
      key: 'broken',
      label: 'Auto-fixed values',
      penalty: round1(brokenPenalty),
      detail:
        cleaning.brokenValuesFixed > 0
          ? `${formatIndianNumber(cleaning.brokenValuesFixed)} values auto-fixed — ${formatPercent(brokenPct)} of all cells`
          : 'No values needed auto-fixing',
    },
    {
      key: 'outliers',
      label: 'Unusual values',
      penalty: round1(outlierPenalty),
      detail:
        outlierTotal > 0
          ? `${formatIndianNumber(outlierTotal)} unusually high or low values in ${formatIndianNumber(cleaning.cleanedRows.length)} clean rows`
          : 'No unusually high or low values spotted',
    },
    {
      key: 'skipped',
      label: 'Skipped columns',
      penalty: round1(skippedPenalty),
      detail:
        skippedCount > 0
          ? `${skippedCount} unclear ${skippedCount === 1 ? 'column was' : 'columns were'} skipped (low confidence)`
          : 'Every column was clear enough to use',
    },
  ];

  const label: HealthScore['label'] =
    score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : score >= 50 ? 'Fair' : 'Needs Attention';

  const issues: HealthIssue[] = [];

  if (cleaning.summaryRowsRemoved > 0) {
    issues.push({
      severity: 'medium',
      title: `${cleaning.summaryRowsRemoved} summary ${cleaning.summaryRowsRemoved === 1 ? 'row' : 'rows'} (Total / Subtotal) removed`,
      detail: 'Non-data totals rows were automatically excluded so sums and averages are never double-counted.',
    });
  }

  if (cleaning.duplicateRowsRemoved > 0) {
    issues.push({
      severity: cleaning.duplicateRowsRemoved > 10 ? 'high' : 'medium',
      title: `${cleaning.duplicateRowsRemoved} duplicate ${cleaning.duplicateRowsRemoved === 1 ? 'row was' : 'rows were'} removed`,
      detail: 'Exact copies were automatically dropped so totals and averages are not double-counted.',
    });
  }

  if (cleaning.missingCellsTotal > 0) {
    const worstCol = [...profiles].sort((a, b) => b.missingCount - a.missingCount)[0];
    issues.push({
      severity: missingPct > 5 ? 'high' : 'low',
      title: `${formatIndianNumber(cleaning.missingCellsTotal)} blank cells found (${formatPercent(missingPct)} of file)`,
      detail: worstCol
        ? `Most blanks were in "${worstCol.label}" (${worstCol.missingCount} missing). Blanks were ignored in averages.`
        : 'Blank entries were left empty instead of turning them into zeroes.',
    });
  }

  if (cleaning.brokenValuesFixed > 0) {
    const hasNumFix = Object.values(cleaning.columnMeta).some((m) => m.numberParsedCount > 0);
    const hasDateFix = Object.values(cleaning.columnMeta).some((m) => m.dateNormalizedCount > 0);
    const fixKind =
      hasNumFix && hasDateFix
        ? 'text-formatted numbers and mixed date styles'
        : hasNumFix
          ? 'text-formatted numbers'
          : 'mixed date styles';
    issues.push({
      severity: 'low',
      title: `${formatIndianNumber(cleaning.brokenValuesFixed)} ${fixKind} standardized`,
      detail: `Automatically cleaned ${fixKind} before computing totals and charts.`,
    });
  }

  if (outlierTotal > 0) {
    issues.push({
      severity: 'medium',
      title: `${outlierTotal} unusually high or low values spotted`,
      detail: 'A few extreme entries sit far outside the typical range and are highlighted in Key Insights below.',
    });
  }

  if (skippedCount > 0) {
    issues.push({
      severity: 'low',
      title: `${skippedCount} unclear ${skippedCount === 1 ? 'column was' : 'columns were'} skipped`,
      detail: 'Columns with low confidence are excluded by default. You can re-assign them in Column Explorer.',
    });
  }

  if (issues.length === 0) {
    issues.push({
      severity: 'low',
      title: 'Clean, ready-to-use file',
      detail: 'No duplicate rows, blank values, or formatting mismatches were detected.',
    });
  }

  return {
    score,
    label,
    completenessPct: Math.round(completenessPct * 10) / 10,
    duplicateRowsRemoved: cleaning.duplicateRowsRemoved,
    brokenValuesFixed: cleaning.brokenValuesFixed,
    outlierValuesFlagged: outlierTotal,
    issues: issues.slice(0, 4),
    breakdown,
    floorApplied,
  };
}

function daysInCalendarMonth(ym: string): number {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}

const MIN_RECORDS_PER_PERIOD = 10;

function computePeriodComparison(
  rows: CleanedRow[],
  dateCol: ColumnProfile | null,
  measureCol: ColumnProfile | null,
  entityNoun: string
): { comparison: PeriodComparison | null; note: string | null } {
  if (!dateCol || !measureCol) return { comparison: null, note: null };

  const monthlyTotals = new Map<
    string,
    { sum: number; count: number; minDay: number; maxDay: number; distinctDays: Set<string> }
  >();
  for (const row of rows) {
    const isoDate = fastIsoDate(row[dateCol.name]);
    const val = getRowNumber(row, measureCol.name);
    if (!isoDate || val === null) continue;
    const ym = isoDate.slice(0, 7);
    const day = Number(isoDate.slice(8, 10)) || 1;
    const bucket = monthlyTotals.get(ym) ?? {
      sum: 0,
      count: 0,
      minDay: day,
      maxDay: day,
      distinctDays: new Set<string>(),
    };
    bucket.sum += val;
    bucket.count += 1;
    if (day < bucket.minDay) bucket.minDay = day;
    if (day > bucket.maxDay) bucket.maxDay = day;
    bucket.distinctDays.add(isoDate);
    monthlyTotals.set(ym, bucket);
  }

  const months = Array.from(monthlyTotals.keys()).sort();
  if (months.length < 2) return { comparison: null, note: null };

  const latestKey = months[months.length - 1];
  const prevKey = months[months.length - 2];
  const latest = monthlyTotals.get(latestKey)!;
  const prev = monthlyTotals.get(prevKey)!;
  const latestLabel = formatMonthYear(latestKey);
  const prevLabel = formatMonthYear(prevKey);

  // Guard 1: Both periods MUST have at least 10 records to compare fairly
  if (latest.count < MIN_RECORDS_PER_PERIOD || prev.count < MIN_RECORDS_PER_PERIOD) {
    return {
      comparison: null,
      note: `Not enough ${entityNoun} in each recent month to compare periods fairly (${latestLabel} has ${latest.count} vs ${prev.count} in ${prevLabel} — at least ${MIN_RECORDS_PER_PERIOD} per period are needed).`,
    };
  }

  const useAverage = isAverageOnlyMeasure(measureCol);
  const latestCalendarDays = daysInCalendarMonth(latestKey);

  // Detect when the latest month is a partial month so we never mislead with a raw monthly drop
  const isPartialPeriod =
    !useAverage &&
    ((latest.maxDay <= 21 && prev.maxDay >= 24) ||
      (latest.maxDay < latestCalendarDays * 0.72 && latest.count < prev.count * 0.68) ||
      (latest.distinctDays.size < prev.distinctDays.size * 0.65 && latest.maxDay < latestCalendarDays - 3));

  // Guard 2: For full-month raw totals, require comparable volume between the two months
  if (!useAverage && !isPartialPeriod) {
    const smaller = Math.min(latest.count, prev.count);
    const larger = Math.max(latest.count, prev.count);
    if (smaller / larger < 0.25) {
      return {
        comparison: null,
        note: `Skipped period comparison — ${latestLabel} (${latest.count} ${entityNoun}) and ${prevLabel} (${prev.count} ${entityNoun}) do not have comparable volume for a fair total comparison.`,
      };
    }
  }

  // Divide partial-period totals by the actual number of active days present in the data for that period
  // (up to the latest date in the file) — never by full-month calendar days or zero.
  const latestDaysCovered = Math.max(1, latest.distinctDays.size);
  const prevDaysCovered = Math.max(1, prev.distinctDays.size);

  const latestMetric = useAverage
    ? latest.sum / latest.count
    : isPartialPeriod
      ? latest.sum / latestDaysCovered
      : latest.sum;
  const prevMetric = useAverage
    ? prev.sum / prev.count
    : isPartialPeriod
      ? prev.sum / prevDaysCovered
      : prev.sum;

  // Sanity guard: if a period has records, its daily average / total can NEVER be reported as 0 (down 100%)
  if (
    !Number.isFinite(latestMetric) ||
    !Number.isFinite(prevMetric) ||
    prevMetric === 0 ||
    (!useAverage && latest.count > 0 && (latestMetric <= 0 || (latest.sum > 0 && latestMetric < 0.01))) ||
    (!useAverage && prev.count > 0 && prevMetric <= 0)
  ) {
    return {
      comparison: null,
      note: `Period comparison between ${latestLabel} and ${prevLabel} was omitted because ${measureCol.label.toLowerCase()} could not be compared reliably across the two periods.`,
    };
  }

  const changePct = ((latestMetric - prevMetric) / Math.abs(prevMetric)) * 100;
  const direction: PeriodComparison['direction'] =
    changePct > 2 ? 'up' : changePct < -2 ? 'down' : 'flat';

  const formattedLatest = formatMeasure(latestMetric, {
    isCurrency: measureCol.isCurrency,
    isPercentage: measureCol.isPercentage,
    compact: true,
  });
  const formattedPrev = formatMeasure(prevMetric, {
    isCurrency: measureCol.isCurrency,
    isPercentage: measureCol.isPercentage,
    compact: true,
  });

  // Final display-level sanity guard: never print "₹0/day" when records exist in the period
  if (
    !useAverage &&
    latest.count > 0 &&
    (formattedLatest === '₹0' || formattedLatest === '0' || formattedLatest === '—')
  ) {
    return {
      comparison: null,
      note: `Period comparison between ${latestLabel} and ${prevLabel} was omitted because ${measureCol.label.toLowerCase()} in ${latestLabel} could not be computed reliably.`,
    };
  }

  const dirWord =
    direction === 'up'
      ? `up ${formatPercent(Math.abs(changePct))}`
      : direction === 'down'
        ? `down ${formatPercent(Math.abs(changePct))}`
        : 'nearly flat';

  const summarySentence = useAverage
    ? `Average ${measureCol.label.toLowerCase()} was ${formattedLatest} in ${latestLabel}, ${dirWord} compared to ${formattedPrev} in ${prevLabel}.`
    : isPartialPeriod
      ? `${latestLabel} is a partial month (${latestDaysCovered} active ${latestDaysCovered === 1 ? 'day' : 'days'} up to day ${latest.maxDay}) — daily average ${measureCol.label.toLowerCase()} is ${formattedLatest}/day, ${dirWord} compared to ${formattedPrev}/day in ${prevLabel}.`
      : `Total ${measureCol.label.toLowerCase()} reached ${formattedLatest} in ${latestLabel}, ${dirWord} compared to ${formattedPrev} in ${prevLabel}.`;

  const basis = useAverage
    ? `Comparing monthly averages across ${latest.count} ${entityNoun} in ${latestLabel} vs ${prev.count} in ${prevLabel}`
    : isPartialPeriod
      ? `Partial month (${latestDaysCovered} active ${latestDaysCovered === 1 ? 'day' : 'days'}, ${formatIndianNumber(latest.count)} ${entityNoun} in ${latestLabel}) vs ${prevDaysCovered} active days (${formatIndianNumber(prev.count)} in ${prevLabel}) · comparing daily averages`
      : `Comparing ${formatIndianNumber(latest.count)} ${entityNoun} in ${latestLabel} vs ${formatIndianNumber(prev.count)} in ${prevLabel}`;

  return {
    comparison: {
      metricLabel: measureCol.label,
      dateColumnLabel: dateCol.label,
      latestPeriodLabel: latestLabel,
      previousPeriodLabel: prevLabel,
      latestValue: latestMetric,
      previousValue: prevMetric,
      changePct,
      direction,
      isCurrency: measureCol.isCurrency,
      aggregation: useAverage ? 'avg' : 'sum',
      isPartialPeriod,
      latestDaysCovered,
      previousDaysCovered: prevDaysCovered,
      unitSuffix: isPartialPeriod ? '/day' : '',
      summarySentence,
      basis,
    },
    note: null,
  };
}

const UNSPECIFIED_GROUP_LABEL = 'Not specified';

interface GroupStatRow {
  group: string;
  sum: number;
  mean: number;
  count: number;
  sharePct: number;
  isUnspecified: boolean;
}

/**
 * Group measure totals by category using the FULL dataset total (including blank categories) as the denominator.
 * Blank category rows are preserved as their own 'Not specified' slice so shares NEVER inflate on partial denominators.
 */
function buildGroupStats(
  rows: CleanedRow[],
  catCol: ColumnProfile,
  measureCol: ColumnProfile
): GroupStatRow[] {
  const map = new Map<string, { sum: number; count: number; isUnspecified: boolean }>();
  let grandTotal = 0;

  for (const row of rows) {
    const val = getRowNumber(row, measureCol.name);
    if (val === null) continue;
    const rawCat = row[catCol.name];
    const trimmed =
      rawCat === null || rawCat === undefined ? '' : String(rawCat).trim();
    const isUnspecified = trimmed === '';
    const key = isUnspecified ? UNSPECIFIED_GROUP_LABEL : trimmed;
    const cur = map.get(key) ?? { sum: 0, count: 0, isUnspecified };
    cur.sum += val;
    cur.count += 1;
    map.set(key, cur);
    grandTotal += val;
  }

  return Array.from(map.entries())
    .map(([group, data]) => ({
      group,
      sum: data.sum,
      mean: data.sum / data.count,
      count: data.count,
      sharePct: grandTotal > 0 ? (data.sum / grandTotal) * 100 : 0,
      isUnspecified: data.isUnspecified,
    }))
    .sort((a, b) => b.sum - a.sum);
}

function splitNamedAndUnspecified(groups: GroupStatRow[]): {
  named: GroupStatRow[];
  unspecified: GroupStatRow | null;
} {
  const named = groups.filter((g) => !g.isUnspecified);
  const unspecified = groups.find((g) => g.isUnspecified) ?? null;
  return { named, unspecified };
}

const TOP_PRODUCT_PRIMARY_PATTERN = /product|item|dish|menu|sku|service|restaurant/i;
const TOP_PRODUCT_FALLBACK_PATTERN = /category|brand|cuisine/i;

function pluralizeTopLabel(label: string): string {
  const key = label.trim().toLowerCase();
  if (key === 'category') return 'Categories';
  if (key === 'dish') return 'Dishes';
  if (key === 'sku') return 'SKUs';
  if (key === 'menu') return 'Menu Items';
  return `${label.trim()}s`;
}

/**
 * Ranked top-10 products (or restaurants / categories / brands) by money total,
 * falling back to row count when the file has no money column. Returns null when
 * the file has no product-like column or fewer than 2 distinct groups — the
 * section simply stays hidden instead of showing a meaningless one-row list.
 */
function computeTopProducts(
  rows: CleanedRow[],
  profiles: ColumnProfile[],
  moneyMeasure: ColumnProfile | null,
  entityNoun: string
): TopProductsRanking | null {
  const activeCols = profiles.filter((c) => !c.skipped && c.type === 'Nominal');
  const productCol =
    activeCols.find((c) => TOP_PRODUCT_PRIMARY_PATTERN.test(c.name)) ??
    activeCols.find((c) => TOP_PRODUCT_FALLBACK_PATTERN.test(c.name));
  if (!productCol) return null;

  const title = `Top ${pluralizeTopLabel(productCol.label)}`;

  if (moneyMeasure) {
    const { named, unspecified } = splitNamedAndUnspecified(
      buildGroupStats(rows, productCol, moneyMeasure)
    );
    if (named.length < 2) return null;
    const total = [...named, ...(unspecified ? [unspecified] : [])].reduce((s, g) => s + g.sum, 0);
    if (total <= 0) return null;
    return {
      title,
      columnLabel: productCol.label,
      metricLabel: moneyMeasure.label,
      isCurrency: true,
      total,
      groupCount: named.length,
      items: named.slice(0, 10).map((g) => ({
        name: g.group,
        value: g.sum,
        count: g.count,
        sharePct: Math.round(g.sharePct * 10) / 10,
      })),
    };
  }

  const counts = new Map<string, number>();
  for (const row of rows) {
    const raw = row[productCol.name];
    const trimmed = raw === null || raw === undefined ? '' : String(raw).trim();
    if (trimmed === '') continue;
    counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
  }
  const ranked = Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
  if (ranked.length < 2) return null;
  const total = ranked.reduce((s, r) => s + r.count, 0);
  return {
    title,
    columnLabel: productCol.label,
    metricLabel: entityNoun.charAt(0).toUpperCase() + entityNoun.slice(1),
    isCurrency: false,
    total,
    groupCount: ranked.length,
    items: ranked.slice(0, 10).map((r) => ({
      name: r.name,
      value: r.count,
      count: r.count,
      sharePct: Math.round((r.count / total) * 1000) / 10,
    })),
  };
}

function unspecifiedShareNote(
  unspecified: GroupStatRow | null,
  colLabel: string,
  isCurrency: boolean
): string {
  if (!unspecified || unspecified.sharePct < 1) return '';
  return ` (${formatMeasure(unspecified.sum, { isCurrency, compact: true })}, or ${formatPercent(unspecified.sharePct)} of total, has no ${colLabel.toLowerCase()} recorded.)`;
}

function buildManagerQuestions(
  rows: CleanedRow[],
  columns: ColumnProfile[],
  industry: IndustryType,
  primaryMeasure: ColumnProfile | null,
  moneyMeasure: ColumnProfile | null,
  periodComparison: PeriodComparison | null,
  basisLine: string,
  entityNoun: string
): ManagerQuestion[] {
  const questions: ManagerQuestion[] = [];
  const activeCols = columns.filter((c) => !c.skipped);

  const findCol = (pattern: RegExp, types?: ColumnType[]) =>
    activeCols.find((c) => pattern.test(c.name) && (!types || types.includes(c.type)));

  // 1. Period comparison question (matched to detected domain & aggregation — never "sales" on weather/HR/clinic)
  if (periodComparison) {
    const isAvg = periodComparison.aggregation === 'avg';
    const questionText =
      industry === 'Banking' && periodComparison.isCurrency
        ? 'Is transaction volume up or down vs the previous month?'
        : industry === 'Food Delivery' && periodComparison.isCurrency
          ? 'Is order value up or down vs the previous month?'
          : industry === 'E-Commerce' && periodComparison.isCurrency
            ? 'Are sales up or down vs the previous month?'
            : isAvg
              ? `Is average ${periodComparison.metricLabel.toLowerCase()} up or down vs the previous month?`
              : `Is total ${periodComparison.metricLabel.toLowerCase()} up or down vs the previous month?`;
    const unit = periodComparison.unitSuffix ?? '';
    const dirLabel =
      periodComparison.direction === 'up'
        ? `Yes — up ${formatPercent(Math.abs(periodComparison.changePct))} from ${periodComparison.previousPeriodLabel}`
        : periodComparison.direction === 'down'
          ? `Down ${formatPercent(Math.abs(periodComparison.changePct))} from ${periodComparison.previousPeriodLabel}`
          : `Holding steady vs ${periodComparison.previousPeriodLabel}`;
    const partialPrefix = periodComparison.isPartialPeriod
      ? `On a daily-average basis (partial ${periodComparison.latestPeriodLabel}), `
      : isAvg
        ? 'Monthly average is '
        : '';
    const answerText = partialPrefix
      ? `${partialPrefix}${dirLabel.charAt(0).toLowerCase()}${dirLabel.slice(1)} (${formatMeasure(periodComparison.latestValue, { isCurrency: periodComparison.isCurrency, compact: true })}${unit} in ${periodComparison.latestPeriodLabel} vs ${formatMeasure(periodComparison.previousValue, { isCurrency: periodComparison.isCurrency, compact: true })}${unit} in ${periodComparison.previousPeriodLabel}).`
      : `${dirLabel} (${formatMeasure(periodComparison.latestValue, { isCurrency: periodComparison.isCurrency, compact: true })} in ${periodComparison.latestPeriodLabel} vs ${formatMeasure(periodComparison.previousValue, { isCurrency: periodComparison.isCurrency, compact: true })} in ${periodComparison.previousPeriodLabel}).`;

    questions.push({
      id: 'mq-period',
      question: questionText,
      answer: answerText,
      highlightValue: `${periodComparison.changePct >= 0 ? '+' : ''}${formatPercent(periodComparison.changePct)}`,
      trendDirection:
        periodComparison.direction === 'up'
          ? 'up'
          : periodComparison.direction === 'down'
            ? 'down'
            : 'neutral',
      basis: periodComparison.basis,
    });
  }

  // 2. Industry-tailored Manager Questions (STRICT RULE: revenue/money questions ONLY use moneyMeasure!)
  if (industry === 'E-Commerce') {
    const categoryCol = findCol(/category|product|brand/i, ['Nominal']);
    const cityCol = findCol(/city|region|state|location/i, ['Nominal']);
    const returnCol = findCol(/return/i, ['Boolean', 'Nominal']);
    const payCol = findCol(/payment/i, ['Nominal']);

    if (categoryCol) {
      if (moneyMeasure) {
        const { named, unspecified } = splitNamedAndUnspecified(
          buildGroupStats(rows, categoryCol, moneyMeasure)
        );
        if (named.length > 0) {
          const top = named[0];
          const extra = unspecifiedShareNote(unspecified, categoryCol.label, true);
          questions.push({
            id: 'mq-top-cat',
            question: 'What sold the most?',
            answer: `${top.group} leads all ${categoryCol.label.toLowerCase()}s with ${formatMeasure(top.sum, { isCurrency: true, compact: true })} across ${formatIndianNumber(top.count)} orders (${formatPercent(top.sharePct)} of total).${extra}`,
            highlightValue: top.group,
            trendDirection: 'up',
            basis: basisLine,
          });
        }
      } else if (categoryCol.topValues && categoryCol.topValues.length > 0) {
        const top = categoryCol.topValues[0];
        questions.push({
          id: 'mq-top-cat',
          question: 'Which category had the most orders?',
          answer: `${top.value} leads by order count with ${formatIndianNumber(top.count)} orders (${formatPercent(top.pct)} of all orders).`,
          highlightValue: top.value,
          trendDirection: 'up',
          basis: basisLine,
        });
      }
    }

    if (cityCol) {
      if (moneyMeasure) {
        const { named, unspecified } = splitNamedAndUnspecified(
          buildGroupStats(rows, cityCol, moneyMeasure)
        );
        if (named.length > 0) {
          const top = named[0];
          const extra = unspecifiedShareNote(unspecified, cityCol.label, true);
          questions.push({
            id: 'mq-top-city',
            question: 'Which city brings in the most revenue?',
            answer: `${top.group} generates ${formatMeasure(top.sum, { isCurrency: true, compact: true })} (${formatPercent(top.sharePct)} of total), averaging ${formatMeasure(top.mean, { isCurrency: true })} per order.${extra}`,
            highlightValue: `${top.group} · ${formatMeasure(top.sum, { isCurrency: true, compact: true })}`,
            trendDirection: 'up',
            basis: basisLine,
          });
        }
      } else {
        questions.push({
          id: 'mq-top-city-no-money',
          question: 'Which city brings in the most revenue?',
          answer:
            'Revenue is not available for this file — no valid money or amount column was parsed.',
          highlightValue: 'Not available',
          trendDirection: 'neutral',
          basis: 'Revenue answers only use verified currency columns and never substitute quantity or counts.',
        });
      }
    } else if (!moneyMeasure) {
      questions.push({
        id: 'mq-no-money',
        question: 'How much revenue was generated?',
        answer:
          'Revenue is not available for this file — no valid money or amount column was parsed.',
        highlightValue: 'Not available',
        trendDirection: 'neutral',
        basis: 'Revenue answers only use verified currency columns and never substitute quantity or counts.',
      });
    }

    if (returnCol) {
      const yesCount = rows.filter((r) => /^(yes|true|1|returned)$/i.test(String(r[returnCol.name] ?? ''))).length;
      const returnRate = (yesCount / Math.max(1, returnCol.validCount)) * 100;
      questions.push({
        id: 'mq-returns',
        question: 'How high is the product return rate?',
        answer: `${formatPercent(returnRate)} of orders (${formatIndianNumber(yesCount)} out of ${formatIndianNumber(returnCol.validCount)}) were returned.`,
        highlightValue: formatPercent(returnRate),
        trendDirection: returnRate > 15 ? 'down' : 'neutral',
        basis: basisLine,
      });
    } else if (payCol && payCol.topValues && payCol.topValues.length > 0) {
      const topPay = payCol.topValues[0];
      questions.push({
        id: 'mq-payment',
        question: 'How do most customers prefer to pay?',
        answer: `${topPay.value} is the #1 payment choice, used in ${formatPercent(topPay.pct)} of all orders (${formatIndianNumber(topPay.count)} orders).`,
        highlightValue: `${topPay.value} (${formatPercent(topPay.pct)})`,
        trendDirection: 'neutral',
        basis: basisLine,
      });
    }
  } else if (industry === 'Food Delivery') {
    const delivCol = findCol(/delivery_?min|delivery_?time/i, ['Continuous', 'Discrete']);
    const ratingCol = findCol(/rating|stars?|satisfaction/i, ['Ordinal', 'Continuous', 'Discrete']);
    const cuisineCol =
      findCol(/cuisine/i, ['Nominal']) ?? findCol(/restaurant/i, ['Nominal']);
    const areaCol = findCol(/area|city|zone/i, ['Nominal']);

    if (delivCol && ratingCol) {
      const fast: number[] = [];
      const slow: number[] = [];
      const xs: number[] = [];
      const ys: number[] = [];
      for (const r of rows) {
        const d = getRowNumber(r, delivCol.name);
        const rt = getRowNumber(r, ratingCol.name);
        if (d === null || rt === null) continue;
        xs.push(d);
        ys.push(rt);
        if (d <= 30) fast.push(rt);
        else if (d >= 40) slow.push(rt);
      }
      const rVal = pearsonR(xs, ys);
      const fastAvg = fast.length > 0 ? fast.reduce((a, b) => a + b, 0) / fast.length : null;
      const slowAvg = slow.length > 0 ? slow.reduce((a, b) => a + b, 0) / slow.length : null;
      if (rVal !== null && rVal < -0.35 && fastAvg !== null && slowAvg !== null) {
        questions.push({
          id: 'mq-deliv-rating',
          question: 'Does delivery time hurt ratings?',
          answer: `Yes — orders delivered under 30 minutes average ${fastAvg.toFixed(1)} stars, while deliveries taking 40+ minutes drop sharply to ${slowAvg.toFixed(1)} stars.`,
          highlightValue: `${fastAvg.toFixed(1)}★ → ${slowAvg.toFixed(1)}★`,
          trendDirection: 'down',
          basis: `Based on ${formatIndianNumber(xs.length)} rated deliveries`,
        });
      }
    }

    if (cuisineCol) {
      const colWord = /restaurant/i.test(cuisineCol.name) ? 'restaurant' : 'cuisine';
      if (moneyMeasure) {
        const { named, unspecified } = splitNamedAndUnspecified(
          buildGroupStats(rows, cuisineCol, moneyMeasure)
        );
        if (named.length > 0) {
          const top = named[0];
          const extra = unspecifiedShareNote(unspecified, cuisineCol.label, true);
          questions.push({
            id: 'mq-top-cuisine',
            question: `Which ${colWord} brings the highest order value?`,
            answer: `${top.group} leads with ${formatMeasure(top.sum, { isCurrency: true, compact: true })} across ${formatIndianNumber(top.count)} orders (${formatPercent(top.sharePct)} of total).${extra}`,
            highlightValue: top.group,
            trendDirection: 'up',
            basis: basisLine,
          });
        }
      } else {
        questions.push({
          id: 'mq-top-cuisine-no-money',
          question: `Which ${colWord} brings the highest order value?`,
          answer: 'Order value revenue is not available for this file — no valid money column was parsed.',
          highlightValue: 'Not available',
          trendDirection: 'neutral',
          basis: basisLine,
        });
      }
    }

    if (areaCol && moneyMeasure) {
      const { named } = splitNamedAndUnspecified(buildGroupStats(rows, areaCol, moneyMeasure));
      if (named.length > 0) {
        const top = named[0];
        questions.push({
          id: 'mq-top-area',
          question: 'Which neighborhood drives the most business?',
          answer: `${top.group} is the busiest area with ${formatIndianNumber(top.count)} orders worth ${formatMeasure(top.sum, { isCurrency: true, compact: true })} (${formatPercent(top.sharePct)} of total).`,
          highlightValue: top.group,
          trendDirection: 'up',
          basis: basisLine,
        });
      }
    }
  } else if (industry === 'Banking') {
    const accCol = findCol(/account_?type/i, ['Nominal']);
    const balCol = findCol(/balance/i, ['Continuous', 'Discrete']);
    const branchCol = findCol(/branch|city/i, ['Nominal']);
    const tierCol = findCol(/credit_?tier/i, ['Ordinal', 'Nominal']);
    const intCol = findCol(/interest/i, ['Continuous', 'Discrete']);

    if (accCol && balCol && balCol.isCurrency) {
      const { named } = splitNamedAndUnspecified(buildGroupStats(rows, accCol, balCol));
      if (named.length > 0) {
        const topTotal = named[0];
        const topAvg = [...named].sort((a, b) => b.mean - a.mean)[0];
        questions.push({
          id: 'mq-acc-bal',
          question: 'Which account type holds the most balance?',
          answer: `${topTotal.group} accounts hold the largest total balance at ${formatMeasure(topTotal.sum, { isCurrency: true, compact: true })}, while ${topAvg.group} accounts have the highest average balance at ${formatMeasure(topAvg.mean, { isCurrency: true, compact: true })}.`,
          highlightValue: `${topTotal.group} · ${formatMeasure(topTotal.sum, { isCurrency: true, compact: true })}`,
          trendDirection: 'up',
          basis: basisLine,
        });
      }
    }

    if (branchCol) {
      if (moneyMeasure) {
        const { named, unspecified } = splitNamedAndUnspecified(
          buildGroupStats(rows, branchCol, moneyMeasure)
        );
        if (named.length > 0) {
          const top = named[0];
          const extra = unspecifiedShareNote(unspecified, branchCol.label, true);
          questions.push({
            id: 'mq-branch',
            question: 'Which branch city processes the highest transaction value?',
            answer: `${top.group} leads all branches with ${formatMeasure(top.sum, { isCurrency: true, compact: true })} across ${formatIndianNumber(top.count)} transactions (${formatPercent(top.sharePct)} of total).${extra}`,
            highlightValue: top.group,
            trendDirection: 'up',
            basis: basisLine,
          });
        }
      } else {
        questions.push({
          id: 'mq-branch-no-money',
          question: 'Which branch city processes the highest transaction value?',
          answer: 'Transaction revenue is not available for this file — no valid money column was parsed.',
          highlightValue: 'Not available',
          trendDirection: 'neutral',
          basis: basisLine,
        });
      }
    }

    if (tierCol && intCol) {
      const groups = buildGroupStats(rows, tierCol, intCol);
      const sortedByRate = [...groups].sort((a, b) => a.mean - b.mean);
      if (sortedByRate.length >= 2) {
        const lowest = sortedByRate[0];
        const highest = sortedByRate[sortedByRate.length - 1];
        questions.push({
          id: 'mq-credit-rate',
          question: 'How do interest rates vary across credit tiers?',
          answer: `${lowest.group} credit customers pay an average of ${lowest.mean.toFixed(1)}% interest, compared to ${highest.mean.toFixed(1)}% for ${highest.group} credit accounts.`,
          highlightValue: `${lowest.mean.toFixed(1)}% vs ${highest.mean.toFixed(1)}%`,
          trendDirection: 'neutral',
          basis: basisLine,
        });
      }
    }
  } else if (industry === 'Weather') {
    const tempCol = findCol(/temp/i, ['Continuous', 'Discrete']);
    const humidCol = findCol(/humidity/i, ['Continuous', 'Discrete']);
    const cityCol = findCol(/city|station|location|region/i, ['Nominal']);
    const condCol = findCol(/condition|weather|sky/i, ['Nominal']);

    if (tempCol && tempCol.mean !== undefined && tempCol.min !== undefined && tempCol.max !== undefined) {
      questions.push({
        id: 'mq-weather-temp',
        question: `What is the typical ${tempCol.label.toLowerCase()} across all readings?`,
        answer: `${tempCol.label} averages ${formatMeasure(tempCol.mean)} across ${formatIndianNumber(tempCol.validCount)} readings, ranging from a low of ${formatMeasure(tempCol.min)} to a peak of ${formatMeasure(tempCol.max)}.`,
        highlightValue: `${formatMeasure(tempCol.mean)} avg`,
        trendDirection: 'neutral',
        basis: basisLine,
      });
    }
    if (cityCol && tempCol) {
      const groups = buildGroupStats(rows, cityCol, tempCol).sort((a, b) => b.mean - a.mean);
      if (groups.length >= 2) {
        const warmest = groups[0];
        const coolest = groups[groups.length - 1];
        questions.push({
          id: 'mq-weather-city',
          question: `Which ${cityCol.label.toLowerCase()} has the highest average ${tempCol.label.toLowerCase()}?`,
          answer: `${warmest.group} is the warmest at ${formatMeasure(warmest.mean)} on average, compared to ${coolest.group} at ${formatMeasure(coolest.mean)}.`,
          highlightValue: `${warmest.group} · ${formatMeasure(warmest.mean)}`,
          trendDirection: 'up',
          basis: basisLine,
        });
      }
    }
    if (humidCol && humidCol.mean !== undefined && questions.length < 4) {
      questions.push({
        id: 'mq-weather-humid',
        question: `What is the average ${humidCol.label.toLowerCase()}?`,
        answer: `${humidCol.label} averages ${formatMeasure(humidCol.mean, { isPercentage: humidCol.isPercentage })} (between ${formatMeasure(humidCol.min ?? 0, { isPercentage: humidCol.isPercentage })} and ${formatMeasure(humidCol.max ?? 0, { isPercentage: humidCol.isPercentage })}).`,
        highlightValue: formatMeasure(humidCol.mean, { isPercentage: humidCol.isPercentage }),
        trendDirection: 'neutral',
        basis: basisLine,
      });
    } else if (condCol && condCol.topValues && condCol.topValues.length > 0 && questions.length < 4) {
      const top = condCol.topValues[0];
      questions.push({
        id: 'mq-weather-cond',
        question: `What is the most common ${condCol.label.toLowerCase()}?`,
        answer: `${top.value} is recorded most often, appearing in ${formatPercent(top.pct)} of readings (${formatIndianNumber(top.count)} readings).`,
        highlightValue: `${top.value} (${formatPercent(top.pct)})`,
        trendDirection: 'neutral',
        basis: basisLine,
      });
    }
  }

  // Fallback / Universal Manager Questions for any uploaded CSV/Excel/JSON/XML
  const primaryIsAvg = isAverageOnlyMeasure(primaryMeasure);
  if (questions.length < 3 && primaryMeasure) {
    const nominalCols = activeCols.filter((c) => c.type === 'Nominal' && !c.isYearOrCode && c.uniqueCount >= 2 && c.uniqueCount <= 20);
    for (const catCol of nominalCols.slice(0, 2)) {
      if (questions.length >= 4) break;
      const { named, unspecified } = splitNamedAndUnspecified(
        buildGroupStats(rows, catCol, primaryMeasure)
      );
      const groups = primaryIsAvg ? [...named].sort((a, b) => b.mean - a.mean) : named;
      if (groups.length >= 2) {
        const top = groups[0];
        const extra = primaryIsAvg
          ? ''
          : unspecifiedShareNote(unspecified, catCol.label, primaryMeasure.isCurrency);
        questions.push({
          id: `mq-gen-${catCol.name}`,
          question: primaryIsAvg
            ? `Which ${catCol.label.toLowerCase()} has the highest average ${primaryMeasure.label.toLowerCase()}?`
            : `Which ${catCol.label.toLowerCase()} contributes the most ${primaryMeasure.label.toLowerCase()}?`,
          answer: primaryIsAvg
            ? `${top.group} has the highest average ${primaryMeasure.label.toLowerCase()} at ${formatMeasure(top.mean, { isCurrency: primaryMeasure.isCurrency, isPercentage: primaryMeasure.isPercentage })} across ${formatIndianNumber(top.count)} ${entityNoun}.`
            : `${top.group} leads with ${formatMeasure(top.sum, { isCurrency: primaryMeasure.isCurrency, compact: true })} (${formatPercent(top.sharePct)} of total across ${formatIndianNumber(top.count)} ${entityNoun}).${extra}`,
          highlightValue: primaryIsAvg
            ? `${top.group} · ${formatMeasure(top.mean, { isCurrency: primaryMeasure.isCurrency, isPercentage: primaryMeasure.isPercentage })}`
            : top.group,
          trendDirection: 'up',
          basis: basisLine,
        });
      }
    }
  }

  if (primaryMeasure && primaryMeasure.mean !== undefined && primaryMeasure.sum !== undefined && questions.length < 4) {
    questions.push({
      id: 'mq-typical',
      question: `What is the typical ${primaryMeasure.label.toLowerCase()} per ${entityNoun.replace(/s$/, '')}?`,
      answer: primaryIsAvg
        ? `The typical entry is ${formatMeasure(primaryMeasure.median ?? primaryMeasure.mean, { isCurrency: primaryMeasure.isCurrency, isPercentage: primaryMeasure.isPercentage })} (average ${formatMeasure(primaryMeasure.mean, { isCurrency: primaryMeasure.isCurrency, isPercentage: primaryMeasure.isPercentage })}), ranging from ${formatMeasure(primaryMeasure.min ?? primaryMeasure.mean, { isCurrency: primaryMeasure.isCurrency, isPercentage: primaryMeasure.isPercentage })} to ${formatMeasure(primaryMeasure.max ?? primaryMeasure.mean, { isCurrency: primaryMeasure.isCurrency, isPercentage: primaryMeasure.isPercentage })}.`
        : `The typical entry is ${formatMeasure(primaryMeasure.median ?? primaryMeasure.mean, { isCurrency: primaryMeasure.isCurrency })} (average ${formatMeasure(primaryMeasure.mean, { isCurrency: primaryMeasure.isCurrency })}), totaling ${formatMeasure(primaryMeasure.sum, { isCurrency: primaryMeasure.isCurrency, compact: true })} overall.`,
      highlightValue: formatMeasure(primaryMeasure.mean, {
        isCurrency: primaryMeasure.isCurrency,
        isPercentage: primaryMeasure.isPercentage,
      }),
      trendDirection: 'neutral',
      basis: basisLine,
    });
  }

  return questions.slice(0, 4);
}

/**
 * Generate Key Insights strictly following all 6 deterministic rules:
 * 1. Top category dominance (>40% share)
 * 2. Trend change (>10%)
 * 3. Group gaps (>25% vs average)
 * 4. Strong correlations (|r| > 0.6) worded plainly — NEVER say "correlation coefficient"
 * 5. Anomaly days (daily totals far from normal)
 * 6. Outlier alerts
 */
function buildKeyInsights(
  rows: CleanedRow[],
  columns: ColumnProfile[],
  primaryMeasure: ColumnProfile | null,
  dateCol: ColumnProfile | null,
  periodComparison: PeriodComparison | null,
  basisLine: string,
  entityNoun: string
): KeyInsight[] {
  const insights: KeyInsight[] = [];
  const activeCols = columns.filter((c) => !c.skipped);

  // Rule 1: Top category dominance (>40% share)
  const catCols = activeCols.filter(
    (c) => (c.type === 'Nominal' || c.type === 'Ordinal') && !c.isYearOrCode && c.uniqueCount >= 2 && c.uniqueCount <= 25
  );

  for (const cat of catCols) {
    if (!cat.topValues || cat.topValues.length === 0) continue;
    const top = cat.topValues[0];
    // Always divide by ALL full-file records matching cat.topValues (never divide Layer 1 counts by mobile sample rows.length)
    const fullDenom = Math.max(1, cat.validCount + cat.missingCount || rows.length);
    const shareOfAll = (top.count / fullDenom) * 100;
    if (shareOfAll > 40) {
      const blankNote =
        cat.missingCount > 0
          ? ` (${formatIndianNumber(cat.missingCount)} ${entityNoun} had no ${cat.label.toLowerCase()} recorded.)`
          : '';
      insights.push({
        id: `ins-dom-${cat.name}`,
        kind: 'dominance',
        categoryLabel: 'Market Concentration',
        headline: `${top.value} accounts for ${formatPercent(shareOfAll)} of all ${entityNoun}`,
        explanation: `More than two-fifths of all ${entityNoun} in ${cat.label} belong to ${top.value} (${formatIndianNumber(top.count)} out of ${formatIndianNumber(fullDenom)}).${blankNote} Relying heavily on one segment is both a strength and a concentration risk.`,
        impactTone: 'neutral',
        basis: basisLine,
        calculation: `Count of "${top.value}" (${formatIndianNumber(top.count)}) divided by all ${formatIndianNumber(fullDenom)} ${entityNoun}${cat.missingCount > 0 ? ` (${formatIndianNumber(cat.missingCount)} blank values included in total denominator)` : ''}.`,
      });
      if (insights.filter((i) => i.kind === 'dominance').length >= 2) break;
    }
  }

  // Rule 2: Trend change (>10%)
  if (periodComparison && Math.abs(periodComparison.changePct) > 10) {
    const isUp = periodComparison.changePct > 0;
    const isAvg = periodComparison.aggregation === 'avg';
    const unit = periodComparison.unitSuffix ?? '';
    insights.push({
      id: 'ins-trend',
      kind: 'trend',
      categoryLabel: 'Period Shift',
      headline: isAvg
        ? `Average ${periodComparison.metricLabel.toLowerCase()} moved ${isUp ? 'up' : 'down'} ${formatPercent(Math.abs(periodComparison.changePct))} in ${periodComparison.latestPeriodLabel}`
        : periodComparison.isPartialPeriod
          ? `Daily average ${periodComparison.metricLabel.toLowerCase()} is ${isUp ? 'up' : 'down'} ${formatPercent(Math.abs(periodComparison.changePct))} in ${periodComparison.latestPeriodLabel}`
          : `${periodComparison.metricLabel} jumped ${isUp ? 'up' : 'down'} ${formatPercent(Math.abs(periodComparison.changePct))} in ${periodComparison.latestPeriodLabel}`,
      explanation: isAvg
        ? `${periodComparison.latestPeriodLabel} averaged ${formatMeasure(periodComparison.latestValue, { isCurrency: periodComparison.isCurrency, compact: true })} compared to ${formatMeasure(periodComparison.previousValue, { isCurrency: periodComparison.isCurrency, compact: true })} in ${periodComparison.previousPeriodLabel}.`
        : periodComparison.isPartialPeriod
          ? `${periodComparison.latestPeriodLabel} covers ${periodComparison.latestDaysCovered} active days in the data, averaging ${formatMeasure(periodComparison.latestValue, { isCurrency: periodComparison.isCurrency, compact: true })}${unit} versus ${formatMeasure(periodComparison.previousValue, { isCurrency: periodComparison.isCurrency, compact: true })}${unit} in ${periodComparison.previousPeriodLabel}.`
          : `${periodComparison.latestPeriodLabel} finished at ${formatMeasure(periodComparison.latestValue, { isCurrency: periodComparison.isCurrency, compact: true })} compared to ${formatMeasure(periodComparison.previousValue, { isCurrency: periodComparison.isCurrency, compact: true })} in ${periodComparison.previousPeriodLabel}.`,
      impactTone: isUp ? 'positive' : 'warning',
      basis: periodComparison.basis,
      calculation: isAvg
        ? `Monthly average for ${periodComparison.latestPeriodLabel} minus ${periodComparison.previousPeriodLabel} average, divided by ${periodComparison.previousPeriodLabel} average.`
        : periodComparison.isPartialPeriod
          ? `Daily average for ${periodComparison.latestPeriodLabel} (${periodComparison.latestDaysCovered} active days) minus ${periodComparison.previousPeriodLabel} daily average (${periodComparison.previousDaysCovered} active days), divided by ${periodComparison.previousPeriodLabel} daily average.`
          : `Monthly total for ${periodComparison.latestPeriodLabel} minus ${periodComparison.previousPeriodLabel}, divided by ${periodComparison.previousPeriodLabel} total.`,
    });
  }

  // Rule 3: Group gaps (>25% vs overall average)
  if (primaryMeasure && primaryMeasure.mean && primaryMeasure.mean > 0) {
    for (const cat of catCols) {
      const groups = buildGroupStats(rows, cat, primaryMeasure).filter(
        (g) => !g.isUnspecified && g.count >= 5
      );
      if (groups.length < 2) continue;
      const overallMean = primaryMeasure.mean;
      const best = [...groups].sort((a, b) => b.mean - a.mean)[0];
      const worst = [...groups].sort((a, b) => a.mean - b.mean)[0];
      const bestDiffPct = ((best.mean - overallMean) / overallMean) * 100;
      const worstDiffPct = ((overallMean - worst.mean) / overallMean) * 100;

      if (bestDiffPct > 25) {
        insights.push({
          id: `ins-gap-${cat.name}`,
          kind: 'group_gap',
          categoryLabel: 'Performance Gap',
          headline: `${best.group} averages ${formatPercent(bestDiffPct, 0)} more ${primaryMeasure.label.toLowerCase()} than normal`,
          explanation: `Entries in ${best.group} average ${formatMeasure(best.mean, { isCurrency: primaryMeasure.isCurrency })} versus the overall average of ${formatMeasure(overallMean, { isCurrency: primaryMeasure.isCurrency })}, while ${worst.group} trails at ${formatMeasure(worst.mean, { isCurrency: primaryMeasure.isCurrency })}.`,
          impactTone: 'positive',
          basis: basisLine,
          calculation: `Average of ${formatIndianNumber(best.count)} "${best.group}" rows compared against the overall mean of ${formatIndianNumber(primaryMeasure.validCount)} valid rows (${primaryMeasure.missingCount} blanks ignored).`,
        });
        break;
      } else if (worstDiffPct > 25) {
        insights.push({
          id: `ins-gap-low-${cat.name}`,
          kind: 'group_gap',
          categoryLabel: 'Performance Gap',
          headline: `${worst.group} sits ${formatPercent(worstDiffPct, 0)} below the overall average`,
          explanation: `${worst.group} averages ${formatMeasure(worst.mean, { isCurrency: primaryMeasure.isCurrency })} in ${primaryMeasure.label.toLowerCase()}, noticeably lower than the dataset average of ${formatMeasure(overallMean, { isCurrency: primaryMeasure.isCurrency })}.`,
          impactTone: 'warning',
          basis: basisLine,
          calculation: `Average of ${formatIndianNumber(worst.count)} "${worst.group}" rows compared against the overall mean of ${formatIndianNumber(primaryMeasure.validCount)} valid rows.`,
        });
        break;
      }
    }
  }

  // Rule 4: Strong relationships (|r| > 0.6) — ALWAYS worded in plain human language, NEVER "correlation coefficient"
  const numericCandidates = activeCols.filter(
    (c) =>
      (c.type === 'Continuous' || c.type === 'Discrete' || (c.type === 'Ordinal' && c.mean !== undefined)) &&
      c.stdDev !== undefined &&
      c.stdDev > 0
  );

  let bestRel: { a: ColumnProfile; b: ColumnProfile; r: number; n: number; score: number } | null = null;
  for (let i = 0; i < numericCandidates.length; i++) {
    for (let j = i + 1; j < numericCandidates.length; j++) {
      const a = numericCandidates[i];
      const b = numericCandidates[j];
      const { r, n } = pearsonFromRows(rows, a.name, b.name);
      if (r !== null && Math.abs(r) > 0.6) {
        // Prioritize actionable outcome pairs (ratings, satisfaction, price, balance, loan) over physical distance/time pairs
        const involvesOutcome =
          /(?:rating|satisfaction|price|value|balance|loan|interest|discount)/i.test(a.name) ||
          /(?:rating|satisfaction|price|value|balance|loan|interest|discount)/i.test(b.name);
        const score = Math.abs(r) + (involvesOutcome ? 0.35 : 0);
        if (!bestRel || score > bestRel.score) {
          bestRel = { a, b, r, n, score };
        }
      }
    }
  }

  if (bestRel) {
    const goesSameWay = bestRel.r > 0;
    const strengthWord = Math.abs(bestRel.r) > 0.8 ? 'strongly' : 'consistently';
    insights.push({
      id: `ins-rel-${bestRel.a.name}-${bestRel.b.name}`,
      kind: 'relationship',
      categoryLabel: 'Clear Pattern',
      headline: goesSameWay
        ? `When ${bestRel.a.label.toLowerCase()} goes up, ${bestRel.b.label.toLowerCase()} goes up too`
        : `When ${bestRel.a.label.toLowerCase()} goes up, ${bestRel.b.label.toLowerCase()} goes down`,
      explanation: `Across ${formatIndianNumber(bestRel.n)} ${entityNoun}, higher ${bestRel.a.label.toLowerCase()} ${strengthWord} pairs with ${goesSameWay ? 'higher' : 'lower'} ${bestRel.b.label.toLowerCase()}.`,
      impactTone: goesSameWay ? 'positive' : 'warning',
      basis: basisLine,
      calculation: `Paired comparison across ${formatIndianNumber(bestRel.n)} complete rows where both ${bestRel.a.label} and ${bestRel.b.label} were recorded.`,
    });
  }

  // Rule 5: Anomaly days (daily totals or daily averages far from normal)
  if (dateCol && primaryMeasure) {
    const useAvg = isAverageOnlyMeasure(primaryMeasure);
    const dailyMap = new Map<string, { sum: number; count: number }>();
    for (const row of rows) {
      const isoDate = fastIsoDate(row[dateCol.name]);
      const val = getRowNumber(row, primaryMeasure.name);
      if (!isoDate || val === null) continue;
      const cur = dailyMap.get(isoDate) ?? { sum: 0, count: 0 };
      cur.sum += val;
      cur.count += 1;
      dailyMap.set(isoDate, cur);
    }

    const days = Array.from(dailyMap.entries()).map(([date, d]) => ({
      date,
      metric: useAvg ? d.sum / d.count : d.sum,
      count: d.count,
    }));

    if (days.length >= 10) {
      const avgDay = days.reduce((s, d) => s + d.metric, 0) / days.length;
      const sdDay = Math.sqrt(
        days.reduce((s, d) => s + (d.metric - avgDay) ** 2, 0) / days.length
      );
      const topDay = [...days].sort((a, b) => b.metric - a.metric)[0];
      if (sdDay > 0 && topDay.metric > avgDay + 2.2 * sdDay) {
        const multiple = avgDay !== 0 ? topDay.metric / avgDay : 1;
        insights.push({
          id: 'ins-anomaly-day',
          kind: 'anomaly_day',
          categoryLabel: 'Unusual Spike Day',
          headline: useAvg
            ? `${formatShortDate(topDay.date)} peaked at ${formatMeasure(topDay.metric, { isCurrency: primaryMeasure.isCurrency, isPercentage: primaryMeasure.isPercentage })} in ${primaryMeasure.label.toLowerCase()}`
            : `${formatShortDate(topDay.date)} saw ${multiple.toFixed(1)}× the normal daily ${primaryMeasure.label.toLowerCase()}`,
          explanation: `That single day reached ${formatMeasure(topDay.metric, { isCurrency: primaryMeasure.isCurrency, isPercentage: primaryMeasure.isPercentage, compact: true })} across ${topDay.count} ${entityNoun}, compared to a typical day of ${formatMeasure(avgDay, { isCurrency: primaryMeasure.isCurrency, isPercentage: primaryMeasure.isPercentage, compact: true })}.`,
          impactTone: 'positive',
          basis: basisLine,
          calculation: `Compared ${days.length} active calendar days; ${formatShortDate(topDay.date)} stood far above the typical daily ${useAvg ? 'average' : 'total'}.`,
        });
      }
    }
  }

  // Rule 6: Outlier alerts
  const outlierCols = activeCols
    .filter((c) => (c.type === 'Continuous' || c.type === 'Discrete') && c.outlierCount > 0)
    .sort((a, b) => b.outlierCount - a.outlierCount);

  if (outlierCols.length > 0) {
    const col = outlierCols[0];
    const outlierVals = col.outlierIndices
      .map((idx) => getRowNumber(rows[idx], col.name))
      .filter((v): v is number => v !== null)
      .sort((a, b) => b - a);
    const highest = outlierVals[0];
    insights.push({
      id: `ins-outlier-${col.name}`,
      kind: 'outlier',
      categoryLabel: 'Extreme Values',
      headline: `${col.outlierCount} unusually extreme ${col.outlierCount === 1 ? 'entry' : 'entries'} spotted in ${col.label}`,
      explanation: `Most ${entityNoun} sit between ${formatMeasure(col.q1 ?? col.min ?? 0, { isCurrency: col.isCurrency, isPercentage: col.isPercentage })} and ${formatMeasure(col.q3 ?? col.max ?? 0, { isCurrency: col.isCurrency, isPercentage: col.isPercentage })}, but the highest value jumped to ${formatMeasure(highest ?? col.max ?? 0, { isCurrency: col.isCurrency, isPercentage: col.isPercentage })}. Double-check whether these are VIP bulk entries or typos.`,
      impactTone: 'warning',
      basis: basisLine,
      calculation: `Checked ${formatIndianNumber(col.validCount)} valid values in ${col.label} (${col.missingCount} blanks ignored) against the typical middle range.`,
    });
  }

  return insights.slice(0, 6);
}

/**
 * Automatically select the right interactive charts for the detected data types:
 * - Line trend for Date/Time + primary measure
 * - Ranked bar for Category + primary measure
 * - Ordered bar for Ordinal (strictly logical order, never alphabetical)
 * - Histogram for Continuous
 * - Scatter for two related numeric columns
 * - Bar for Discrete / Nominal
 */
function buildCharts(
  rows: CleanedRow[],
  columns: ColumnProfile[],
  primaryMeasure: ColumnProfile | null,
  dateCol: ColumnProfile | null,
  basisLine: string,
  entityNoun: string,
  detailSampling?: DetailSamplingInfo
): ChartSpec[] {
  const charts: ChartSpec[] = [];
  const activeCols = columns.filter((c) => !c.skipped);

  const primaryIsAvg = isAverageOnlyMeasure(primaryMeasure);

  // 1. Line Trend: Date/Time + primary measure (monthly average for temperature/rating/humidity/%, monthly total for additive measures)
  if (dateCol && primaryMeasure) {
    const monthly = new Map<string, { sum: number; count: number }>();
    for (const r of rows) {
      const isoDate = fastIsoDate(r[dateCol.name]);
      const val = getRowNumber(r, primaryMeasure.name);
      if (!isoDate || val === null) continue;
      const ym = isoDate.slice(0, 7);
      const cur = monthly.get(ym) ?? { sum: 0, count: 0 };
      cur.sum += val;
      cur.count += 1;
      monthly.set(ym, cur);
    }

    const sortedMonths = Array.from(monthly.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    if (sortedMonths.length >= 2) {
      charts.push({
        id: `chart-trend-${dateCol.name}-${primaryMeasure.name}`,
        kind: 'line_trend',
        title: primaryIsAvg
          ? `Average ${primaryMeasure.label} Over Time`
          : `${primaryMeasure.label} Over Time`,
        subtitle: primaryIsAvg
          ? `Monthly average across ${sortedMonths.length} months`
          : `Monthly total across ${sortedMonths.length} months`,
        xLabel: dateCol.label,
        yLabel: primaryIsAvg ? `Avg ${primaryMeasure.label}` : primaryMeasure.label,
        isCurrencyY: primaryMeasure.isCurrency,
        isPercentageY: primaryMeasure.isPercentage,
        data: sortedMonths.map(([ym, d]) => ({
          label: formatMonthYear(ym),
          value: primaryIsAvg ? Math.round((d.sum / d.count) * 10) / 10 : Math.round(d.sum),
          count: d.count,
          meta: `${formatIndianNumber(d.count)} ${entityNoun}`,
        })),
        basis: basisLine,
      });
    }
  }

  // 2. Ranked Horizontal Bar: Top Nominal Category + Primary Measure
  const nominalCols = activeCols.filter(
    (c) => c.type === 'Nominal' && !c.isYearOrCode && c.uniqueCount >= 2 && c.uniqueCount <= 25
  );

  if (nominalCols.length > 0 && primaryMeasure) {
    const preferredCat =
      nominalCols.find((c) => /category|cuisine|account_?type|city|branch|area|department|channel/i.test(c.name)) ??
      nominalCols[0];
    const rawGroups = buildGroupStats(rows, preferredCat, primaryMeasure);
    const groups = (primaryIsAvg ? [...rawGroups].sort((a, b) => b.mean - a.mean) : rawGroups).slice(0, 8);
    if (groups.length >= 2) {
      charts.push({
        id: `chart-ranked-${preferredCat.name}`,
        kind: 'ranked_bar',
        title: primaryIsAvg
          ? `Average ${primaryMeasure.label} by ${preferredCat.label}`
          : `Total ${primaryMeasure.label} by ${preferredCat.label}`,
        subtitle: primaryIsAvg
          ? `Ranked from highest to lowest average`
          : `Ranked from highest to lowest contributor`,
        xLabel: primaryMeasure.label,
        yLabel: preferredCat.label,
        isCurrencyY: primaryMeasure.isCurrency,
        isPercentageY: primaryMeasure.isPercentage,
        data: groups.map((g) => ({
          label: g.group,
          value: primaryIsAvg ? Math.round(g.mean * 10) / 10 : Math.round(g.sum),
          count: g.count,
          meta: primaryIsAvg
            ? `${formatIndianNumber(g.count)} ${entityNoun}`
            : `${formatPercent(g.sharePct)} share · avg ${formatMeasure(g.mean, { isCurrency: primaryMeasure.isCurrency })}`,
        })),
        highlightIndex: 0,
        basis: basisLine,
      });
    }

    // Add a second ranked breakdown if we have a city/location column distinct from the first
    const secondCat = nominalCols.find(
      (c) => c.name !== preferredCat.name && /city|branch|area|region|payment|brand|department/i.test(c.name)
    );
    if (secondCat) {
      const rawGroups2 = buildGroupStats(rows, secondCat, primaryMeasure);
      const groups2 = (primaryIsAvg ? [...rawGroups2].sort((a, b) => b.mean - a.mean) : rawGroups2).slice(0, 7);
      if (groups2.length >= 2) {
        charts.push({
          id: `chart-ranked-${secondCat.name}`,
          kind: 'ranked_bar',
          title: primaryIsAvg
            ? `Average ${primaryMeasure.label} by ${secondCat.label}`
            : `${primaryMeasure.label} by ${secondCat.label}`,
          subtitle: `Comparison across top ${secondCat.label.toLowerCase()} groups`,
          xLabel: primaryMeasure.label,
          yLabel: secondCat.label,
          isCurrencyY: primaryMeasure.isCurrency,
          isPercentageY: primaryMeasure.isPercentage,
          data: groups2.map((g) => ({
            label: g.group,
            value: primaryIsAvg ? Math.round(g.mean * 10) / 10 : Math.round(g.sum),
            count: g.count,
            meta: primaryIsAvg
              ? `${formatIndianNumber(g.count)} ${entityNoun}`
              : `${formatPercent(g.sharePct)} share · ${formatIndianNumber(g.count)} ${entityNoun}`,
          })),
          highlightIndex: 0,
          basis: basisLine,
        });
      }
    }
  }

  // 3. Ordered Bar for Ordinal columns (STRICTLY ordered, NEVER alphabetical)
  const ordinalCols = activeCols.filter(
    (c) => c.type === 'Ordinal' && c.topValues && c.topValues.length >= 2
  );
  const maxOrdinalCharts = charts.length >= 3 ? 1 : 2;
  for (const ord of ordinalCols.slice(0, maxOrdinalCharts)) {
    const order = ord.ordinalOrder ?? ord.topValues!.map((t) => t.value);
    const countMap = new Map(ord.topValues!.map((t) => [t.value, t]));
    const orderedData: ChartDataPoint[] = order
      .filter((label) => countMap.has(label))
      .map((label) => {
        const entry = countMap.get(label)!;
        const isStar = /^[1-5]$/.test(label);
        return {
          label: isStar ? `${label} ★` : label,
          value: entry.count,
          meta: `${formatPercent(entry.pct)} of all ${entityNoun}`,
        };
      });

    if (orderedData.length >= 2) {
      charts.push({
        id: `chart-ordinal-${ord.name}`,
        kind: 'ordered_bar',
        title: `${ord.label} Distribution (Ordered Scale)`,
        subtitle: `Displayed in natural scale order — lowest to highest`,
        xLabel: ord.label,
        yLabel: `Number of ${entityNoun}`,
        data: orderedData,
        basis: basisLine,
      });
    }
  }

  // 4. Correlation Heatmap (when >= 3 numeric columns) OR Scatter Plot (when 2 numeric columns)
  const numericColsAll = activeCols.filter(
    (c) =>
      (c.type === 'Continuous' ||
        (c.type === 'Ordinal' && c.mean !== undefined) ||
        (c.type === 'Discrete' && !c.isYearOrCode && c.uniqueCount >= 3)) &&
      c.stdDev !== undefined &&
      c.stdDev > 0
  );

  // Prioritize Continuous currency -> Continuous -> numeric Ordinal -> Discrete, capped at 6 columns for legibility
  const numericColsPrioritized = [...numericColsAll]
    .sort((a, b) => {
      const score = (c: ColumnProfile) =>
        (c.type === 'Continuous' ? 30 : c.type === 'Ordinal' ? 15 : 10) +
        (c.isCurrency ? 12 : 0) +
        (c.name === primaryMeasure?.name ? 20 : 0);
      return score(b) - score(a);
    })
    .slice(0, 6);

  if (numericColsPrioritized.length >= 3) {
    const n = numericColsPrioritized.length;
    const matrix: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    let strongestPair: { labelA: string; labelB: string; r: number } | undefined;
    const pairPoints: ChartDataPoint[] = [];

    for (let i = 0; i < n; i++) {
      matrix[i][i] = 1;
      for (let j = i + 1; j < n; j++) {
        const a = numericColsPrioritized[i];
        const b = numericColsPrioritized[j];
        const { r: rawR } = pearsonFromRows(rows, a.name, b.name);
        const rRounded = rawR !== null && Number.isFinite(rawR) ? Math.round(rawR * 100) / 100 : 0;
        matrix[i][j] = rRounded;
        matrix[j][i] = rRounded;

        if (!strongestPair || Math.abs(rRounded) > Math.abs(strongestPair.r)) {
          strongestPair = { labelA: a.label, labelB: b.label, r: rRounded };
        }
        pairPoints.push({
          label: `${a.label} ↔ ${b.label}`,
          value: rRounded,
          meta:
            Math.abs(rRounded) >= 0.7
              ? 'Very strong'
              : Math.abs(rRounded) >= 0.45
                ? 'Strong'
                : Math.abs(rRounded) >= 0.25
                  ? 'Moderate'
                  : 'Weak',
        });
      }
    }

    pairPoints.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));

    const compactAxisLabel = (label: string): string => {
      const cleaned = label
        .replace(/\s*\([^)]*\)/g, '')
        .replace(/\bTransaction\b/gi, 'Txn')
        .replace(/\bDelivery\b/gi, 'Delivery')
        .replace(/\bMinutes\b/gi, 'Min')
        .replace(/\bQuantity\b/gi, 'Qty')
        .replace(/\bPercentage\b/gi, '%')
        .replace(/\bDiscount\b/gi, 'Disc')
        .replace(/\bAmount\b/gi, 'Amt')
        .trim();
      if (cleaned.length <= 13) return cleaned;
      return `${cleaned.slice(0, 12).trimEnd()}…`;
    };

    charts.push({
      id: `chart-heatmap-${numericColsPrioritized.map((c) => c.name).slice(0, 3).join('-')}`,
      kind: 'correlation_heatmap',
      title: 'Numeric Correlation Heatmap',
      subtitle: `Pairwise movement across ${n} numeric columns (−1.00 opposite to +1.00 together)`,
      xLabel: 'Numeric columns',
      yLabel: 'Correlation (r)',
      data: pairPoints.slice(0, 8),
      heatmap: {
        labels: numericColsPrioritized.map((c) => c.label),
        shortLabels: numericColsPrioritized.map((c) => compactAxisLabel(c.label)),
        matrix,
        strongestPair,
      },
      basis: detailSampling
        ? basisLine
        : `Calculated across ${formatIndianNumber(rows.length)} clean ${entityNoun}`,
    });
  } else {
    // Scatter Plot for strongest pair when only 2 numeric columns exist
    const scatterCols = activeCols.filter(
      (c) =>
        (c.type === 'Continuous' || (c.type === 'Ordinal' && c.mean !== undefined)) &&
        c.stdDev !== undefined &&
        c.stdDev > 0
    );
    let bestPair: { a: ColumnProfile; b: ColumnProfile; r: number; totalPairs: number } | null = null;

    for (let i = 0; i < scatterCols.length; i++) {
      for (let j = i + 1; j < scatterCols.length; j++) {
        const a = scatterCols[i];
        const b = scatterCols[j];
        if (a.type === 'Ordinal' && b.type === 'Ordinal') continue;
        const { r: rVal, n: totalPairs } = pearsonFromRows(rows, a.name, b.name);
        if (rVal !== null && (!bestPair || Math.abs(rVal) > Math.abs(bestPair.r))) {
          const swap = a.type === 'Ordinal' && b.type === 'Continuous';
          bestPair = swap
            ? { a: b, b: a, r: rVal, totalPairs }
            : { a, b, r: rVal, totalPairs };
        }
      }
    }

    if (bestPair && bestPair.totalPairs >= 10) {
      // Visual dot cap (<=140 plotted dots); correlation r is always computed from ALL paired rows
      const step = Math.max(1, Math.floor(bestPair.totalPairs / 140));
      const plotted: ChartDataPoint[] = [];
      let pairIdx = 0;
      for (let i = 0; i < rows.length; i++) {
        const vx = getRowNumber(rows[i], bestPair.a.name);
        if (vx === null) continue;
        const vy = getRowNumber(rows[i], bestPair.b.name);
        if (vy === null) continue;
        if (pairIdx % step === 0 && plotted.length < 160) {
          plotted.push({
            label: `${bestPair.a.label}: ${formatMeasure(vx, { isCurrency: bestPair.a.isCurrency })}`,
            value: vy,
            x: vx,
            y: vy,
            meta: `${bestPair.b.label}: ${formatMeasure(vy, { isCurrency: bestPair.b.isCurrency })}`,
          });
        }
        pairIdx++;
      }

      const directionNote =
        bestPair.r > 0.35
          ? `Higher ${bestPair.a.label.toLowerCase()} tends to come with higher ${bestPair.b.label.toLowerCase()}`
          : bestPair.r < -0.35
            ? `Higher ${bestPair.a.label.toLowerCase()} tends to pull ${bestPair.b.label.toLowerCase()} down`
            : `Comparing ${bestPair.a.label.toLowerCase()} against ${bestPair.b.label.toLowerCase()}`;

      charts.push({
        id: `chart-scatter-${bestPair.a.name}-${bestPair.b.name}`,
        kind: 'scatter',
        title: `${bestPair.a.label} vs ${bestPair.b.label}`,
        subtitle: directionNote,
        xLabel: bestPair.a.label,
        yLabel: bestPair.b.label,
        isCurrencyX: bestPair.a.isCurrency,
        isCurrencyY: bestPair.b.isCurrency,
        data: plotted,
        trendSlope: bestPair.r,
        basis: detailSampling
          ? basisLine
          : `Calculated across ${formatIndianNumber(bestPair.totalPairs)} paired ${entityNoun}`,
      });
    }
  }

  // Helper: linear-interpolated quantile on a pre-sorted ascending array
  const quantile = (sorted: number[], p: number): number => {
    if (sorted.length === 0) return 0;
    const pos = (sorted.length - 1) * p;
    const base = Math.floor(pos);
    const rest = pos - base;
    return sorted[base + 1] !== undefined
      ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
      : sorted[base];
  };

  // Helper: build a Box Plot chart for any continuous column
  const createBoxPlotChart = (col: ColumnProfile, rawVals: number[]): ChartSpec => {
    const q1 = quantile(rawVals, 0.25);
    const med = quantile(rawVals, 0.5);
    const q3 = quantile(rawVals, 0.75);
    const iqr = Math.max(0, q3 - q1);
    const lowFence = q1 - 1.5 * iqr;
    const highFence = q3 + 1.5 * iqr;
    const inFence = rawVals.filter((v) => v >= lowFence && v <= highFence);
    const whiskerLow = inFence.length > 0 ? inFence[0] : rawVals[0];
    const whiskerHigh = inFence.length > 0 ? inFence[inFence.length - 1] : rawVals[rawVals.length - 1];
    const allOutliers = rawVals.filter((v) => v < lowFence || v > highFence);
    const maxDots = 72;
    let plottedOutliers = allOutliers;
    if (allOutliers.length > maxDots) {
      plottedOutliers = [];
      const lastIdx = allOutliers.length - 1;
      for (let i = 0; i < maxDots; i++) {
        plottedOutliers.push(allOutliers[Math.round((i * lastIdx) / (maxDots - 1))]);
      }
    }

    const fmtVal = (v: number) =>
      formatMeasure(v, { isCurrency: col.isCurrency, isPercentage: col.isPercentage, compact: false });

    return {
      id: `chart-boxplot-${col.name}`,
      kind: 'box_plot',
      title: `Spread & Outliers of ${col.label}`,
      subtitle: `Quartiles, typical whisker range, and ${formatIndianNumber(allOutliers.length)} flagged ${allOutliers.length === 1 ? 'outlier' : 'outliers'}`,
      xLabel: col.label,
      yLabel: col.label,
      isCurrencyX: col.isCurrency,
      isCurrencyY: col.isCurrency,
      isPercentageY: col.isPercentage,
      data: [
        { label: 'Min whisker', value: whiskerLow, meta: `Lowest typical ${col.label.toLowerCase()}` },
        { label: 'Q1 (25%)', value: q1, meta: `25% of ${entityNoun} fall below ${fmtVal(q1)}` },
        { label: 'Median (50%)', value: med, meta: `Middle value across ${formatIndianNumber(rawVals.length)} ${entityNoun}` },
        { label: 'Q3 (75%)', value: q3, meta: `75% of ${entityNoun} fall below ${fmtVal(q3)}` },
        { label: 'Max whisker', value: whiskerHigh, meta: `Upper typical fence (${fmtVal(whiskerHigh)})` },
        ...(allOutliers.length > 0
          ? [{ label: 'Peak outlier', value: rawVals[rawVals.length - 1], meta: `${formatIndianNumber(allOutliers.length)} total outliers` }]
          : []),
      ],
      boxPlot: {
        min: rawVals[0],
        whiskerLow,
        q1,
        median: med,
        q3,
        whiskerHigh,
        max: rawVals[rawVals.length - 1],
        iqr,
        outliers: plottedOutliers,
        outlierCount: allOutliers.length,
        count: rawVals.length,
      },
      basis: basisLine,
      entityNoun,
    };
  };

  // Helper: build a clean 4–6 bin Histogram for a continuous column
  const createHistogramChart = (col: ColumnProfile, rawVals: number[]): ChartSpec => {
    const p98 = rawVals[Math.min(rawVals.length - 1, Math.floor(rawVals.length * 0.98))];
    const minV = rawVals[0];
    const maxAll = rawVals[rawVals.length - 1];
    const span = Math.max(p98 - minV, 1);
    const binWidth = computeNiceStep(span / 6);
    const startEdge = Math.max(0, Math.floor(minV / binWidth) * binWidth);
    const binCount = Math.max(4, Math.min(6, Math.ceil((p98 - startEdge) / binWidth)));
    const hasOverflow = maxAll > startEdge + binCount * binWidth;

    const bins: ChartDataPoint[] = Array.from({ length: binCount }, (_, idx) => {
      const start = startEdge + idx * binWidth;
      const end = start + binWidth;
      const isLastOverflow = idx === binCount - 1 && hasOverflow;
      const compactStart = formatAxisCompact(start, col.isCurrency);
      const compactEnd = formatAxisCompact(end, false);
      const fullStart = formatMeasure(start, {
        isCurrency: col.isCurrency,
        isPercentage: col.isPercentage,
        compact: false,
      });
      const fullEnd = formatMeasure(end, {
        isCurrency: col.isCurrency,
        isPercentage: col.isPercentage,
        compact: false,
      });
      return {
        label: isLastOverflow ? `${fullStart} and above` : `${fullStart} – ${fullEnd}`,
        shortLabel: isLastOverflow ? `${compactStart}+` : `${compactStart}–${compactEnd}`,
        value: 0,
        meta: '',
      };
    });

    for (const v of rawVals) {
      const idx = Math.min(binCount - 1, Math.max(0, Math.floor((v - startEdge) / binWidth)));
      bins[idx].value += 1;
    }
    for (const b of bins) {
      b.meta = `${formatPercent((b.value / rawVals.length) * 100)} of ${entityNoun}`;
    }

    return {
      id: `chart-hist-${col.name}`,
      kind: 'histogram',
      title: `Spread of ${col.label}`,
      subtitle: `How individual ${entityNoun} cluster across value ranges`,
      xLabel: col.label,
      yLabel: `Count of ${entityNoun}`,
      data: bins,
      basis: basisLine,
    };
  };

  // 5. Box Plot vs Histogram for Continuous columns
  // Prefer Box Plot in place of Histogram for the primary measure when outlier count or skew is high;
  // emit a Histogram for a clean secondary continuous column (or primary when outliers are low).
  const continuousCols = activeCols.filter((c) => c.type === 'Continuous' && !c.isYearOrCode);
  let histogramEmitted = false;
  let boxPlotEmitted = false;

  if (primaryMeasure && primaryMeasure.type === 'Continuous') {
    const rawVals = extractSortedNumbers(rows, primaryMeasure.name);

    if (rawVals.length >= 10) {
      const q1 = quantile(rawVals, 0.25);
      const med = quantile(rawVals, 0.5);
      const q3 = quantile(rawVals, 0.75);
      const iqr = Math.max(0, q3 - q1);
      const outlierCnt = rawVals.filter((v) => v < q1 - 1.5 * iqr || v > q3 + 1.5 * iqr).length;
      const meanVal = primaryMeasure.mean ?? med;
      const stronglySkewed =
        med > 0 && (meanVal / med >= 1.35 || med / Math.max(meanVal, 0.001) >= 1.35);
      const highOutliers = outlierCnt >= 5 || outlierCnt / rawVals.length >= 0.03;

      if (highOutliers || stronglySkewed) {
        charts.push(createBoxPlotChart(primaryMeasure, rawVals));
        boxPlotEmitted = true;
      } else {
        charts.push(createHistogramChart(primaryMeasure, rawVals));
        histogramEmitted = true;
      }
    }
  }

  // Emit complementary distribution chart on a secondary Continuous column (never duplicate same column)
  const secondaryContCols = continuousCols.filter((c) => c.name !== primaryMeasure?.name);
  if (boxPlotEmitted && !histogramEmitted && secondaryContCols.length > 0) {
    // Pick the cleanest (lowest outlier count) secondary continuous column for a readable histogram
    const cleanHistCol = [...secondaryContCols].sort((a, b) => a.outlierCount - b.outlierCount)[0];
    const secVals = extractSortedNumbers(rows, cleanHistCol.name);
    if (secVals.length >= 10) {
      charts.push(createHistogramChart(cleanHistCol, secVals));
      histogramEmitted = true;
    }
  } else if (!boxPlotEmitted && secondaryContCols.length > 0) {
    // If primary was symmetric, check if another continuous column is skewed / outlier-heavy for a box plot
    const skewedCol = [...secondaryContCols]
      .filter((c) => c.outlierCount >= 3 || (c.median && c.mean && c.mean > c.median * 1.3))
      .sort((a, b) => b.outlierCount - a.outlierCount)[0];
    if (skewedCol) {
      const secVals = extractSortedNumbers(rows, skewedCol.name);
      if (secVals.length >= 10) {
        charts.push(createBoxPlotChart(skewedCol, secVals));
        boxPlotEmitted = true;
      }
    }
  }

  // 6. Donut chart for a share-friendly Nominal column (2–6 distinct values) not already plotted;
  //    falls back to Bar chart for Discrete / wider categorical columns.
  const unusedDonutCols = activeCols.filter(
    (c) =>
      c.type === 'Nominal' &&
      !c.isYearOrCode &&
      c.topValues &&
      c.topValues.length >= 2 &&
      c.uniqueCount >= 2 &&
      c.uniqueCount <= 6 &&
      !charts.some((ch) => ch.id.includes(c.name))
  );

  const donutCandidate =
    unusedDonutCols.find((c) =>
      /payment|transaction_?type|order_?type|dietary|channel|account_?type|status|segment|gender|plan|tier/i.test(
        c.name
      )
    ) ?? unusedDonutCols[0];

  if (donutCandidate) {
    // Compute Layer 2 detail slice counts directly from `rows` (full file on desktop; spread sample on mobile >30k)
    const donutCounts = new Map<string, number>();
    for (let i = 0; i < rows.length; i++) {
      const raw = rows[i][donutCandidate.name];
      if (raw === null || raw === undefined) continue;
      const s = typeof raw === 'string' ? raw.trim() : String(raw).trim();
      if (!s) continue;
      donutCounts.set(s, (donutCounts.get(s) ?? 0) + 1);
    }
    const detailDenom = Math.max(1, rows.length);
    const slices = Array.from(donutCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([value, count]) => ({
        value,
        count,
        pct: (count / detailDenom) * 100,
      }));
    const totalSliceCount = slices.reduce((s, t) => s + t.count, 0);
    if (slices.length >= 2 && totalSliceCount > 0) {
      charts.push({
        id: `chart-donut-${donutCandidate.name}`,
        kind: 'donut',
        title: `${donutCandidate.label} Share`,
        subtitle: `Share of ${formatIndianNumber(totalSliceCount)} ${entityNoun} across ${slices.length} ${donutCandidate.label.toLowerCase()} groups`,
        xLabel: donutCandidate.label,
        yLabel: `Count of ${entityNoun}`,
        data: slices.map((t) => ({
          label: t.value,
          value: t.count,
          meta: `${formatPercent(t.pct)} share`,
        })),
        donutTotal: totalSliceCount,
        entityNoun,
        basis: basisLine,
      });
    }
  } else {
    const barCandidate =
      activeCols.find(
        (c) => c.type === 'Nominal' && /payment|transaction_?type|brand/i.test(c.name) && c.topValues
      ) ??
      activeCols.find(
        (c) => c.type === 'Discrete' && c.topValues && c.topValues.length >= 2 && c.topValues.length <= 10
      );

    if (barCandidate && barCandidate.topValues && !charts.some((ch) => ch.id.includes(barCandidate.name))) {
      charts.push({
        id: `chart-bar-${barCandidate.name}`,
        kind: 'bar',
        title: `${barCandidate.label} Breakdown`,
        subtitle: `Count of ${entityNoun} per ${barCandidate.label.toLowerCase()}`,
        xLabel: barCandidate.label,
        yLabel: `Count of ${entityNoun}`,
        data: barCandidate.topValues.slice(0, 7).map((t) => ({
          label: t.value,
          value: t.count,
          meta: `${formatPercent(t.pct)} share`,
        })),
        basis: basisLine,
      });
    }
  }

  return charts.slice(0, 8);
}

export interface AnalysisOptions {
  isMobile?: boolean;
  onProgress?: (progress: AnalysisProgress) => void;
}

/**
 * Lightweight cleaning context without row copies — lets UI re-run column overrides
 * against the single copy of `report.cleanedRows` without retaining a duplicate raw dataset.
 */
export interface CleaningContext {
  fileName: string;
  fileFormat: ParsedDataset['fileFormat'];
  columns: string[];
  rawRowCount: number;
  cleanRowCount: number;
  summaryRowsRemoved: number;
  duplicateRowsRemoved: number;
  brokenValuesFixed: number;
  missingCellsTotal: number;
  totalCells: number;
  cleaningLog: CleaningResult['cleaningLog'];
  columnMeta: CleaningResult['columnMeta'];
  layer1: CleaningResult['layer1'];
  detailSampling?: DetailSamplingInfo;
}

export function extractCleaningContext(
  cleaning: CleaningResult,
  columns: string[],
  fileName: string,
  fileFormat: ParsedDataset['fileFormat']
): CleaningContext {
  return {
    fileName,
    fileFormat,
    columns,
    rawRowCount: cleaning.rawRowCount,
    cleanRowCount: cleaning.cleanRowCount,
    summaryRowsRemoved: cleaning.summaryRowsRemoved,
    duplicateRowsRemoved: cleaning.duplicateRowsRemoved,
    brokenValuesFixed: cleaning.brokenValuesFixed,
    missingCellsTotal: cleaning.missingCellsTotal,
    totalCells: cleaning.totalCells,
    cleaningLog: cleaning.cleaningLog,
    columnMeta: cleaning.columnMeta,
    layer1: cleaning.layer1,
    detailSampling: cleaning.detailSampling,
  };
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function buildTopCorrelations(
  rows: CleanedRow[],
  profiles: ColumnProfile[],
  entityNoun: string
): CorrelationPair[] {
  const numericPool = profiles.filter(
    (c) =>
      !c.skipped &&
      !c.isYearOrCode &&
      (c.type === 'Continuous' ||
        c.type === 'Discrete' ||
        (c.type === 'Ordinal' && c.mean !== undefined))
  );
  const rawCorrs: {
    colA: ColumnProfile;
    colB: ColumnProfile;
    r: number;
    n: number;
  }[] = [];
  for (let i = 0; i < numericPool.length; i++) {
    for (let j = i + 1; j < numericPool.length; j++) {
      const a = numericPool[i];
      const b = numericPool[j];
      const { r, n } = pearsonFromRows(rows, a.name, b.name);
      if (r !== null && Math.abs(r) >= 0.32) {
        rawCorrs.push({ colA: a, colB: b, r, n });
      }
    }
  }
  return rawCorrs
    .sort((a, b) => Math.abs(b.r) - Math.abs(a.r))
    .slice(0, 4)
    .map(({ colA, colB, r, n }) => {
      const absR = Math.abs(r);
      const direction: 'same' | 'opposite' = r >= 0 ? 'same' : 'opposite';
      const strengthLabel: CorrelationPair['strengthLabel'] =
        absR >= 0.7 ? 'Very strong' : absR >= 0.5 ? 'Strong' : 'Moderate';
      return {
        id: `corr-${colA.name}-${colB.name}`,
        colALabel: colA.label,
        colBLabel: colB.label,
        direction,
        strengthLabel,
        strengthPct: Math.min(100, Math.max(10, Math.round(absR * 100))),
        summary:
          direction === 'same'
            ? `Higher ${colA.label} consistently goes hand-in-hand with higher ${colB.label}.`
            : `When ${colA.label} rises, ${colB.label} tends to drop.`,
        basis: `Across ${formatIndianNumber(n)} paired ${entityNoun}`,
      };
    });
}

function assembleReportFromParts(
  cleaning: CleaningResult,
  columns: string[],
  fileName: string,
  fileFormat: ParsedDataset['fileFormat'],
  profiles: ColumnProfile[],
  industry: IndustryType,
  industryConfidence: number,
  entityNoun: string,
  primaryMeasure: ColumnProfile | null,
  moneyMeasure: ColumnProfile | null,
  dateRangeLabel: string | null,
  periodComparison: PeriodComparison | null,
  periodComparisonNote: string | null,
  managerQuestions: ManagerQuestion[],
  insights: KeyInsight[],
  charts: ChartSpec[],
  topCorrelations: CorrelationPair[],
  topProducts: TopProductsRanking | null
): AnalysisReport {
  // Append outlier & skipped column notes to Cleaning Log
  const cleaningLog = [...cleaning.cleaningLog];
  const outlierCols = profiles.filter((c) => !c.skipped && c.outlierCount > 0);
  if (outlierCols.length > 0) {
    const totalOutliers = outlierCols.reduce((s, c) => s + c.outlierCount, 0);
    cleaningLog.push({
      id: 'clean-outliers',
      category: 'outliers',
      summary: `Flagged ${totalOutliers} extreme ${totalOutliers === 1 ? 'value' : 'values'} across ${outlierCols.length} ${outlierCols.length === 1 ? 'column' : 'columns'}`,
      detail: `Highlighted unusually high or low entries in ${outlierCols.map((c) => `${c.label} (${c.outlierCount})`).join(', ')}.`,
      count: totalOutliers,
    });
  }

  const skippedColumns = profiles
    .filter((c) => c.skipped)
    .map((c) => ({
      name: c.name,
      reason: c.skipReason ?? `Skipped ${c.name} — not sure what it is`,
      confidence: c.confidence,
    }));

  if (skippedColumns.length > 0) {
    cleaningLog.push({
      id: 'clean-skipped',
      category: 'columns',
      summary: `Skipped ${skippedColumns.length} low-confidence ${skippedColumns.length === 1 ? 'column' : 'columns'}`,
      detail: skippedColumns.map((s) => s.reason).join('; '),
      count: skippedColumns.length,
    });
  }

  const health = computeHealthScore(cleaning, profiles);

  // Dashboard Top KPI: Layer 1 exact full-file headline total (never sampled on any device)
  const moneySummary = buildMoneySummary(profiles, moneyMeasure);
  const kpiCol = moneyMeasure ?? primaryMeasure;
  let primaryMetric: PrimaryMetricSummary | null = null;
  if (kpiCol && kpiCol.sum !== undefined && kpiCol.mean !== undefined) {
    const avgOnly = isAverageOnlyMeasure(kpiCol);
    const val = avgOnly ? kpiCol.mean : kpiCol.sum;
    const formattedExact = formatMeasure(val, {
      isCurrency: kpiCol.isCurrency,
      isPercentage: kpiCol.isPercentage,
      compact: false,
    });
    primaryMetric = {
      label: avgOnly ? `Average ${kpiCol.label}` : `Total ${kpiCol.label}`,
      formattedValue: formatMeasure(val, {
        isCurrency: kpiCol.isCurrency,
        isPercentage: kpiCol.isPercentage,
        compact: !avgOnly,
      }),
      exactValue: val,
      formattedExactValue: formattedExact,
      sublabel: avgOnly
        ? `Across ${formatIndianNumber(kpiCol.validCount)} ${entityNoun}`
        : `Average ${formatMeasure(kpiCol.mean, {
            isCurrency: kpiCol.isCurrency,
            isPercentage: kpiCol.isPercentage,
            compact: false,
          })} per ${entityNoun.replace(/s$/, '')}`,
    };
  }

  // Dashboard Anomaly / Extreme Alerts (plain language, deterministic IQR flags)
  const anomalyAlerts: AnomalyAlert[] = profiles
    .filter(
      (c) =>
        !c.skipped &&
        (c.type === 'Continuous' || c.type === 'Discrete') &&
        c.outlierCount > 0 &&
        c.q1 !== undefined &&
        c.q3 !== undefined &&
        c.max !== undefined
    )
    .sort((a, b) => b.outlierCount - a.outlierCount)
    .slice(0, 4)
    .map((col) => {
      const typicalLow = formatMeasure(col.q1!, {
        isCurrency: col.isCurrency,
        isPercentage: col.isPercentage,
        compact: false,
      });
      const typicalHigh = formatMeasure(col.q3!, {
        isCurrency: col.isCurrency,
        isPercentage: col.isPercentage,
        compact: false,
      });
      const maxStr = formatMeasure(col.max!, {
        isCurrency: col.isCurrency,
        isPercentage: col.isPercentage,
        compact: false,
      });
      return {
        id: `anom-${col.name}`,
        columnName: col.name,
        columnLabel: col.label,
        count: col.outlierCount,
        highestValue: maxStr,
        typicalRange: `${typicalLow} – ${typicalHigh}`,
        summary: `${formatIndianNumber(col.outlierCount)} unusual ${
          col.outlierCount === 1 ? 'entry sits' : 'entries sit'
        } well outside the typical ${typicalLow} – ${typicalHigh} range (highest: ${maxStr}).`,
      };
    });

  return {
    id: `rpt-${Date.now()}`,
    generatedAt: new Date().toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    fileName,
    fileFormat,
    industry,
    industryConfidence,
    rowCountRaw: cleaning.rawRowCount,
    rowCountClean: cleaning.cleanRowCount,
    detailRowCount: cleaning.cleanedRows.length,
    detailSampling: cleaning.detailSampling,
    layer1: cleaning.layer1,
    columnCount: columns.length,
    dateRangeLabel,
    entityNoun,
    primaryMetric,
    moneySummary,
    health,
    cleaningLog,
    skippedColumns,
    columns: profiles,
    cleanedRows: cleaning.cleanedRows,
    periodComparison,
    periodComparisonNote,
    managerQuestions,
    insights,
    anomalyAlerts,
    topCorrelations,
    charts,
    topProducts,
  };
}

function buildBasisLine(
  cleaning: CleaningResult,
  entityNoun: string,
  dateRangeLabel: string | null
): string {
  const base = cleaning.detailSampling
    ? `Based on representative sample of ${formatIndianNumber(cleaning.cleanedRows.length)} of ${formatIndianNumber(cleaning.cleanRowCount)} ${entityNoun} (mobile)`
    : `Based on ${formatIndianNumber(cleaning.cleanRowCount)} ${entityNoun}`;
  return dateRangeLabel ? `${base}, ${dateRangeLabel}` : base;
}

function finalizeAnalysisSync(
  cleaning: CleaningResult,
  columns: string[],
  fileName: string,
  fileFormat: ParsedDataset['fileFormat'],
  typeOverrides: Record<string, ColumnType | 'SKIP'> = {}
): AnalysisReport {
  const profiles = classifyColumns(columns, cleaning, typeOverrides);
  const { industry, confidence: industryConfidence, entityNoun } = detectIndustry(columns);

  const moneyMeasure = pickMoneyMeasure(profiles, industry);
  const primaryMeasure = pickPrimaryMeasure(profiles, industry);
  const dateCol = pickPrimaryDate(profiles);
  const dateRangeLabel = dateCol?.dateRangeLabel ?? null;
  const basisLine = buildBasisLine(cleaning, entityNoun, dateRangeLabel);

  const isRevenueDomain =
    industry === 'E-Commerce' || industry === 'Food Delivery' || industry === 'Banking';
  const periodMeasure = isRevenueDomain ? moneyMeasure : primaryMeasure;
  let periodComparison: PeriodComparison | null = null;
  let periodComparisonNote: string | null = null;

  if (dateCol && isRevenueDomain && !moneyMeasure) {
    periodComparisonNote =
      'Period revenue comparison is not available for this file — no valid money or amount column was parsed.';
  } else {
    const periodResult = computePeriodComparison(
      cleaning.cleanedRows,
      dateCol,
      periodMeasure,
      entityNoun
    );
    periodComparison = periodResult.comparison;
    periodComparisonNote = periodResult.note;
  }

  const managerQuestions = buildManagerQuestions(
    cleaning.cleanedRows,
    profiles,
    industry,
    primaryMeasure,
    moneyMeasure,
    periodComparison,
    basisLine,
    entityNoun
  );
  const insights = buildKeyInsights(
    cleaning.cleanedRows,
    profiles,
    primaryMeasure,
    dateCol,
    periodComparison,
    basisLine,
    entityNoun
  );
  const charts = buildCharts(
    cleaning.cleanedRows,
    profiles,
    primaryMeasure,
    dateCol,
    basisLine,
    entityNoun,
    cleaning.detailSampling
  );
  const topCorrelations = buildTopCorrelations(cleaning.cleanedRows, profiles, entityNoun);
  const topProducts = computeTopProducts(cleaning.cleanedRows, profiles, moneyMeasure, entityNoun);

  return assembleReportFromParts(
    cleaning,
    columns,
    fileName,
    fileFormat,
    profiles,
    industry,
    industryConfidence,
    entityNoun,
    primaryMeasure,
    moneyMeasure,
    dateRangeLabel,
    periodComparison,
    periodComparisonNote,
    managerQuestions,
    insights,
    charts,
    topCorrelations,
    topProducts
  );
}

async function finalizeAnalysisAsync(
  cleaning: CleaningResult,
  columns: string[],
  fileName: string,
  fileFormat: ParsedDataset['fileFormat'],
  typeOverrides: Record<string, ColumnType | 'SKIP'> = {},
  onProgress?: (progress: AnalysisProgress) => void
): Promise<AnalysisReport> {
  const totalRows = cleaning.cleanRowCount;

  onProgress?.({
    stageIndex: 2,
    phase: 'Classifying columns & computing exact totals',
    processedRows: totalRows,
    totalRows,
    percent: 58,
  });
  await yieldToMain();

  const profiles = classifyColumns(columns, cleaning, typeOverrides);
  const { industry, confidence: industryConfidence, entityNoun } = detectIndustry(columns);

  const moneyMeasure = pickMoneyMeasure(profiles, industry);
  const primaryMeasure = pickPrimaryMeasure(profiles, industry);
  const dateCol = pickPrimaryDate(profiles);
  const dateRangeLabel = dateCol?.dateRangeLabel ?? null;
  const basisLine = buildBasisLine(cleaning, entityNoun, dateRangeLabel);

  onProgress?.({
    stageIndex: 3,
    phase: 'Comparing periods & building insights',
    processedRows: totalRows,
    totalRows,
    percent: 72,
  });
  await yieldToMain();

  const isRevenueDomain =
    industry === 'E-Commerce' || industry === 'Food Delivery' || industry === 'Banking';
  const periodMeasure = isRevenueDomain ? moneyMeasure : primaryMeasure;
  let periodComparison: PeriodComparison | null = null;
  let periodComparisonNote: string | null = null;

  if (dateCol && isRevenueDomain && !moneyMeasure) {
    periodComparisonNote =
      'Period revenue comparison is not available for this file — no valid money or amount column was parsed.';
  } else {
    const periodResult = computePeriodComparison(
      cleaning.cleanedRows,
      dateCol,
      periodMeasure,
      entityNoun
    );
    periodComparison = periodResult.comparison;
    periodComparisonNote = periodResult.note;
  }

  const managerQuestions = buildManagerQuestions(
    cleaning.cleanedRows,
    profiles,
    industry,
    primaryMeasure,
    moneyMeasure,
    periodComparison,
    basisLine,
    entityNoun
  );
  const insights = buildKeyInsights(
    cleaning.cleanedRows,
    profiles,
    primaryMeasure,
    dateCol,
    periodComparison,
    basisLine,
    entityNoun
  );

  onProgress?.({
    stageIndex: 4,
    phase: 'Generating charts & correlations',
    processedRows: totalRows,
    totalRows,
    percent: 86,
  });
  await yieldToMain();

  const charts = buildCharts(
    cleaning.cleanedRows,
    profiles,
    primaryMeasure,
    dateCol,
    basisLine,
    entityNoun,
    cleaning.detailSampling
  );
  const topCorrelations = buildTopCorrelations(cleaning.cleanedRows, profiles, entityNoun);
  const topProducts = computeTopProducts(cleaning.cleanedRows, profiles, moneyMeasure, entityNoun);

  onProgress?.({
    stageIndex: 5,
    phase: 'Finalizing manager-ready report',
    processedRows: totalRows,
    totalRows,
    percent: 100,
  });
  await yieldToMain();

  return assembleReportFromParts(
    cleaning,
    columns,
    fileName,
    fileFormat,
    profiles,
    industry,
    industryConfidence,
    entityNoun,
    primaryMeasure,
    moneyMeasure,
    dateRangeLabel,
    periodComparison,
    periodComparisonNote,
    managerQuestions,
    insights,
    charts,
    topCorrelations,
    topProducts
  );
}

/**
 * Re-run classification & report assembly from the single existing copy of `cleanedRows`
 * and lightweight `CleaningContext` (zero duplicate row storage in memory).
 */
export function rebuildReportWithOverrides(
  cleanedRows: CleanedRow[],
  context: CleaningContext,
  typeOverrides: Record<string, ColumnType | 'SKIP'>
): AnalysisReport {
  const cleaning: CleaningResult = {
    cleanedRows,
    rawRowCount: context.rawRowCount,
    cleanRowCount: context.cleanRowCount,
    summaryRowsRemoved: context.summaryRowsRemoved,
    duplicateRowsRemoved: context.duplicateRowsRemoved,
    brokenValuesFixed: context.brokenValuesFixed,
    missingCellsTotal: context.missingCellsTotal,
    totalCells: context.totalCells,
    cleaningLog: context.cleaningLog,
    columnMeta: context.columnMeta,
    layer1: context.layer1,
    detailSampling: context.detailSampling,
  };
  return finalizeAnalysisSync(
    cleaning,
    context.columns,
    context.fileName,
    context.fileFormat,
    typeOverrides
  );
}

/**
 * Chunked async analysis for an in-memory ParsedDataset (samples, pasted tables, Excel/JSON/XML).
 * Feeds StreamingCleaner in non-blocking chunks so the browser UI never freezes.
 */
export async function analyzeDatasetAsync(
  dataset: ParsedDataset,
  typeOverrides: Record<string, ColumnType | 'SKIP'> = {},
  options?: AnalysisOptions
): Promise<{ report: AnalysisReport; context: CleaningContext }> {
  const isMobile = options?.isMobile ?? detectMobileDevice();
  const onProgress = options?.onProgress;

  try {
    const { columns, rows } = dataset;
    const totalRaw = rows.length;

    const sniffCount = Math.min(totalRaw, 2000);
    const sniffRows: unknown[][] = new Array(sniffCount);
    for (let i = 0; i < sniffCount; i++) {
      const r = rows[i];
      const arr = new Array<unknown>(columns.length);
      for (let c = 0; c < columns.length; c++) {
        arr[c] = r[columns[c]];
      }
      sniffRows[i] = arr;
    }

    const cleaner = new StreamingCleaner(columns, sniffRows, { isMobile });
    const CHUNK_SIZE = 5000;

    for (let i = 0; i < totalRaw; i += CHUNK_SIZE) {
      const end = Math.min(totalRaw, i + CHUNK_SIZE);
      for (let j = i; j < end; j++) {
        cleaner.processObjectRow(rows[j]);
      }
      const pct = Math.min(52, Math.round(10 + (end / Math.max(1, totalRaw)) * 42));
      onProgress?.({
        stageIndex: end < totalRaw / 2 ? 0 : 1,
        phase: 'Cleaning & computing exact full-file totals',
        processedRows: end,
        totalRows: totalRaw,
        percent: pct,
      });
      if (end < totalRaw) {
        await yieldToMain();
      }
    }

    const cleaning = cleaner.finalize();
    const context = extractCleaningContext(cleaning, columns, dataset.fileName, dataset.fileFormat);
    const report = await finalizeAnalysisAsync(
      cleaning,
      columns,
      dataset.fileName,
      dataset.fileFormat,
      typeOverrides,
      onProgress
    );
    return { report, context };
  } catch (err) {
    if (err instanceof FriendlyFileError) throw err;
    if (isMemoryError(err)) {
      throw new FriendlyFileError(MEMORY_SAFETY_ERROR_MESSAGE);
    }
    throw err;
  }
}

/**
 * True single-pass streaming file analyzer:
 * - CSV/TSV/TXT: streams directly from `File` in 1 MB chunks -> StreamingCleaner -> Layer 1 + Layer 2
 *   without ever holding the raw CSV string or a duplicate row array in memory.
 * - Excel/JSON/XML: parses then runs chunked async StreamingCleaner.
 * - Catches genuine browser memory allocation failures with the honest safety-valve message.
 */
export async function analyzeUploadedFile(
  file: File,
  options?: AnalysisOptions
): Promise<{ report: AnalysisReport; context: CleaningContext }> {
  const isMobile = options?.isMobile ?? detectMobileDevice();
  const onProgress = options?.onProgress;
  const lower = file.name.toLowerCase();

  try {
    if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
      onProgress?.({
        stageIndex: 0,
        phase: 'Inspecting columns & headers',
        processedRows: 0,
        percent: 4,
      });
      await yieldToMain();

      const forcedDelimiter = lower.endsWith('.tsv') ? '\t' : undefined;
      const { headers, delimiter, sniffRows } = await sniffCsvFile(file, 1200, forcedDelimiter);
      const cleaner = new StreamingCleaner(headers, sniffRows, { isMobile });

      let processedRaw = 0;
      let prevBytesRead = 0;
      const SUB_CHUNK = 5000;

      await streamCsvFileChunks(
        file,
        delimiter,
        async (batch, bytesRead, totalBytes) => {
          const chunkSpan = Math.max(0, bytesRead - prevBytesRead);
          const batchLen = Math.max(1, batch.length);

          for (let i = 0; i < batch.length; i += SUB_CHUNK) {
            const end = Math.min(batch.length, i + SUB_CHUNK);
            for (let j = i; j < end; j++) {
              cleaner.processArrayRow(batch[j]);
            }
            processedRaw += end - i;

            const effectiveBytes = prevBytesRead + (end / batchLen) * chunkSpan;
            const byteFraction = totalBytes > 0 ? Math.min(1, effectiveBytes / totalBytes) : 1;
            const isAtEnd = bytesRead >= totalBytes && end >= batch.length;
            const estimatedTotal = isAtEnd
              ? processedRaw
              : byteFraction > 0.02
                ? Math.max(processedRaw, Math.round(processedRaw / byteFraction))
                : undefined;

            onProgress?.({
              stageIndex: byteFraction < 0.5 ? 0 : 1,
              phase: 'Reading, cleaning & computing full-file totals',
              processedRows: processedRaw,
              totalRows: estimatedTotal,
              percent: Math.min(52, Math.round(6 + byteFraction * 46)),
            });
            await yieldToMain();
          }

          prevBytesRead = bytesRead;
        },
        1024 * 1024
      );

      if (cleaner.rawRowCount < 2) {
        throw new FriendlyFileError(
          'We found headers, but not enough data rows to analyse. Add at least two rows of data and try again.'
        );
      }

      const cleaning = cleaner.finalize();
      const context = extractCleaningContext(cleaning, headers, file.name, 'CSV');
      const report = await finalizeAnalysisAsync(
        cleaning,
        headers,
        file.name,
        'CSV',
        {},
        onProgress
      );
      return { report, context };
    }

    // Excel / JSON / XML
    onProgress?.({
      stageIndex: 0,
      phase: 'Reading file contents',
      processedRows: 0,
      percent: 8,
    });
    await yieldToMain();

    const parsed = await parseUploadedFile(file);
    return await analyzeDatasetAsync(parsed, {}, { isMobile, onProgress });
  } catch (err) {
    if (err instanceof FriendlyFileError) throw err;
    if (isMemoryError(err)) {
      throw new FriendlyFileError(MEMORY_SAFETY_ERROR_MESSAGE);
    }
    throw err;
  }
}

/**
 * Master deterministic synchronous analysis pipeline — converts any ParsedDataset into a complete Manager-Ready Report.
 * Accepts optional `{ isMobile }` so tests and callers can exercise both desktop full-file and mobile two-layer modes.
 */
export function runAutoAnalysis(
  dataset: ParsedDataset,
  typeOverrides: Record<string, ColumnType | 'SKIP'> = {},
  options?: { isMobile?: boolean }
): AnalysisReport {
  const cleaning = cleanDataset(dataset, { isMobile: options?.isMobile });
  return finalizeAnalysisSync(
    cleaning,
    dataset.columns,
    dataset.fileName,
    dataset.fileFormat,
    typeOverrides
  );
}
