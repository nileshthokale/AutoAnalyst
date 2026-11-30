import { parseNumericText } from './cleaner';
import { formatIndianNumber } from './formatters';
import { FriendlyFileError } from './uploadLimits';

export type StatTestId =
  | 'one-sample-t'
  | 'welch-t'
  | 'paired-t'
  | 'chi-square'
  | 'pearson';

export interface StatTestSummaryItem {
  label: string;
  n: number;
  mean?: number;
  sd?: number;
  extra?: string;
}

export interface StatTestResult {
  testId: StatTestId;
  testName: string;
  alpha: number;
  tails: 'two-tailed';
  statisticLabel: 't' | 'χ²' | 'r';
  statistic: number;
  /** Secondary t-statistic (used by Pearson correlation alongside r) */
  tStatistic?: number;
  df: number | null;
  pValue: number;
  formattedPValue: string;
  significant: boolean;
  verdictHeadline: string;
  verdictBody: string;
  summaries: StatTestSummaryItem[];
  whatItDoesNotProve: string;
  warningNote?: string;
}

export interface StatTestDefinition {
  id: StatTestId;
  label: string;
  shortLabel: string;
  whenToUse: string;
  whichTestRule: string;
  whatItDoesNotProve: string;
}

export const ALPHA_LEVEL = 0.05;

export const STAT_TEST_DEFINITIONS: Record<StatTestId, StatTestDefinition> = {
  'one-sample-t': {
    id: 'one-sample-t',
    label: 'One-sample t-test',
    shortLabel: 'One-sample t',
    whenToUse:
      'Use when comparing one group’s average against a known benchmark, target, or promise (for example, delivery time vs. a 30-minute target).',
    whichTestRule: 'One group vs. a fixed target or benchmark → One-sample t-test.',
    whatItDoesNotProve:
      'What this does not prove: a significant difference from the target does not explain why the gap happened or prove any single fix will work.',
  },
  'welch-t': {
    id: 'welch-t',
    label: "Two-sample t-test (Welch's)",
    shortLabel: 'Two-sample t',
    whenToUse:
      'Use when comparing averages from two separate, unrelated groups such as Control vs. Variant A/B or Store A vs. Store B (does not assume equal spread).',
    whichTestRule: 'Two separate groups’ averages → Two-sample t-test (Welch’s).',
    whatItDoesNotProve:
      'What this does not prove: it does not prove which factor caused the difference unless the two groups were randomly assigned in a controlled test.',
  },
  'paired-t': {
    id: 'paired-t',
    label: 'Paired t-test',
    shortLabel: 'Paired t',
    whenToUse:
      'Use when the exact same people, stores, or items are measured twice — such as Before vs. After training or Campaign Month 1 vs. Month 2.',
    whichTestRule: 'Same subjects measured twice (Before & After) → Paired t-test.',
    whatItDoesNotProve:
      'What this does not prove: it does not rule out outside changes over time (seasonality, practice effect, or concurrent events) between the two measurements.',
  },
  'chi-square': {
    id: 'chi-square',
    label: 'Chi-square test of independence',
    shortLabel: 'Chi-square',
    whenToUse:
      'Use when comparing category counts in a contingency table (rows = groups, columns = categories) to see if outcomes differ across groups.',
    whichTestRule: 'Counts across categories or groups in a table → Chi-square test.',
    whatItDoesNotProve:
      'What this does not prove: it tells you the table pattern is unlikely by chance, not which individual cell caused it or that one category caused another.',
  },
  pearson: {
    id: 'pearson',
    label: 'Pearson correlation test',
    shortLabel: 'Pearson r',
    whenToUse:
      'Use when checking whether two numeric measurements for the same items rise or fall together in a straight-line pattern.',
    whichTestRule: 'Two numbers measured per item to check linear link → Pearson correlation.',
    whatItDoesNotProve:
      'What this does not prove: correlation never proves causation — a third hidden variable or coincidence could drive both numbers together.',
  },
};

export const STAT_TEST_ORDER: StatTestId[] = [
  'one-sample-t',
  'welch-t',
  'paired-t',
  'chi-square',
  'pearson',
];

export interface StatTestExampleInputs {
  oneSampleList: string;
  oneSampleComparison: string;
  welchGroupA: string;
  welchGroupB: string;
  pairedBefore: string;
  pairedAfter: string;
  chiSquareGrid: string;
  pearsonX: string;
  pearsonY: string;
}

export const STAT_TEST_EXAMPLES: StatTestExampleInputs = {
  oneSampleList: '31, 34, 29, 35, 32, 33, 36, 30, 34, 33',
  oneSampleComparison: '30',
  welchGroupA: '18, 21, 19, 22, 20, 17, 23, 21',
  welchGroupB: '24, 26, 23, 28, 25, 22, 27, 25, 24',
  pairedBefore: '72, 68, 75, 71, 69, 74, 70, 73',
  pairedAfter: '76, 71, 76, 75, 70, 78, 74, 77',
  chiSquareGrid: '45, 35, 20\n28, 42, 30',
  pearsonX: '10, 15, 20, 25, 30, 35, 40, 45, 50, 55',
  pearsonY: '28, 36, 31, 48, 42, 57, 50, 68, 63, 74',
};

// ============================================================================
// Pure TypeScript Mathematical Special Functions (Zero external dependencies)
// ============================================================================

const LANCZOS_G = 7;
const LANCZOS_COEFFS = [
  0.99999999999980993,
  676.5203681218851,
  -1259.1392167224028,
  771.32342877765313,
  -176.61502916214059,
  12.507343278686905,
  -0.13857109526572012,
  9.9843695780195716e-6,
  1.5056327351493116e-7,
];

/**
 * Natural logarithm of the Gamma function ln(Γ(z)) via Lanczos approximation.
 */
export function logGamma(z: number): number {
  if (z < 0.5) {
    return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const shifted = z - 1;
  let x = LANCZOS_COEFFS[0];
  for (let i = 1; i < LANCZOS_COEFFS.length; i++) {
    x += LANCZOS_COEFFS[i] / (shifted + i);
  }
  const t = shifted + LANCZOS_G + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(x);
}

function betaContinuedFraction(a: number, b: number, x: number): number {
  const MAX_ITER = 300;
  const EPS = 3e-14;
  const FPMIN = 1e-300;

  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= MAX_ITER; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;

    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < EPS) break;
  }

  return h;
}

/**
 * Regularized incomplete beta function I_x(a, b) via Lentz continued fraction.
 */
export function regularizedIncompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );

  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaContinuedFraction(a, b, x)) / a;
  }
  return 1 - (bt * betaContinuedFraction(b, a, 1 - x)) / b;
}

/**
 * Exact two-tailed p-value for Student's t-distribution with arbitrary real df > 0.
 */
export function studentTTwoTailedPValue(tStat: number, df: number): number {
  if (!Number.isFinite(df) || df <= 0) return Number.NaN;
  if (!Number.isFinite(tStat)) return 0;
  if (tStat === 0) return 1;

  const x = df / (df + tStat * tStat);
  const p = regularizedIncompleteBeta(x, df / 2, 0.5);
  return Math.max(0, Math.min(1, p));
}

/**
 * Regularized upper incomplete gamma function Q(a, x) = Γ(a, x) / Γ(a).
 */
export function regularizedUpperIncompleteGamma(a: number, x: number): number {
  if (x <= 0) return 1;
  const MAX_ITER = 500;
  const EPS = 3e-14;
  const FPMIN = 1e-300;
  const logGa = logGamma(a);

  if (x < a + 1) {
    // Series representation for lower P(a, x), then Q = 1 - P
    let ap = a;
    let delta = 1 / a;
    let sum = delta;
    for (let i = 0; i < MAX_ITER; i++) {
      ap += 1;
      delta *= x / ap;
      sum += delta;
      if (Math.abs(delta) < Math.abs(sum) * EPS) break;
    }
    const lower = sum * Math.exp(-x + a * Math.log(x) - logGa);
    return Math.max(0, Math.min(1, 1 - lower));
  }

  // Modified Lentz continued fraction for upper Q(a, x)
  let b = x + 1 - a;
  let c = 1 / FPMIN;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= MAX_ITER; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = b + an / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < EPS) break;
  }
  const upper = Math.exp(-x + a * Math.log(x) - logGa) * h;
  return Math.max(0, Math.min(1, upper));
}

/**
 * Exact right-tail p-value for the Chi-square distribution with integer df >= 1.
 */
export function chiSquareUpperPValue(chiSquareStat: number, df: number): number {
  if (!Number.isFinite(df) || df <= 0) return Number.NaN;
  if (chiSquareStat <= 0) return 1;
  return regularizedUpperIncompleteGamma(df / 2, chiSquareStat / 2);
}

export function formatPValue(pValue: number): string {
  if (!Number.isFinite(pValue)) return '—';
  if (pValue < 0.0001) return 'p < 0.0001';
  return `p = ${pValue.toFixed(4)}`;
}

// ============================================================================
// Input Parsers
// ============================================================================

/**
 * Parse a list of numbers from pasted text (comma, space, tab, semicolon, or newline separated).
 * Supports an optional non-numeric header line on row 1 (e.g. "Before\n72\n68").
 * Strictly rejects non-numeric tokens inside the value body so paired/correlation lists cannot misalign silently.
 */
export function parseStatNumberList(rawText: string, fieldLabel = 'this list'): number[] {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    throw new FriendlyFileError(`Enter at least 2 numeric values in ${fieldLabel}.`);
  }

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  let bodyLines = lines;
  if (lines.length >= 2) {
    const firstTokens = lines[0].split(/[\t,;\s|]+/).filter(Boolean);
    const firstHasNumeric = firstTokens.some((t) => parseNumericText(t) !== null);
    if (!firstHasNumeric && lines[0].length <= 64) {
      bodyLines = lines.slice(1);
    }
  }

  const rawTokens: string[] = [];
  for (const line of bodyLines) {
    const lineHasCurrency = /[₹$€£]|rs\.?|inr/i.test(line);
    if (line.includes('\t')) {
      rawTokens.push(...line.split('\t'));
    } else if (line.includes(';')) {
      rawTokens.push(...line.split(';'));
    } else if (line.includes('|')) {
      rawTokens.push(...line.split('|'));
    } else if (!lineHasCurrency && line.includes(',')) {
      rawTokens.push(...line.split(','));
    } else {
      const parts = line.split(/\s+/).filter(Boolean);
      if (parts.length > 1 && !(lineHasCurrency && parseNumericText(line) !== null)) {
        rawTokens.push(...parts);
      } else {
        rawTokens.push(line);
      }
    }
  }

  const values: number[] = [];
  for (const rawToken of rawTokens) {
    const token = rawToken.trim();
    if (!token) continue;
    const parsed = parseNumericText(token);
    if (parsed === null || !Number.isFinite(parsed.value)) {
      throw new FriendlyFileError(
        `Found non-numeric value "${token}" in ${fieldLabel}. Remove text labels inside the numbers or keep only one header on the first line.`
      );
    }
    values.push(parsed.value);
  }

  return values;
}

/**
 * Parse a single scalar number (e.g., comparison value μ0 for one-sample t-test).
 */
export function parseScalarNumber(rawText: string, fieldLabel = 'comparison value'): number {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new FriendlyFileError(`Enter a numeric ${fieldLabel}.`);
  }
  const parsed = parseNumericText(trimmed);
  if (parsed === null || !Number.isFinite(parsed.value)) {
    throw new FriendlyFileError(`"${trimmed}" is not a valid number for ${fieldLabel}.`);
  }
  return parsed.value;
}

/**
 * Parse a pasted contingency table grid of non-negative counts for the Chi-square test.
 * Rows are separated by newlines; cells by comma, tab, semicolon, pipe, or spaces.
 */
export function parseChiSquareGrid(rawText: string): number[][] {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    throw new FriendlyFileError(
      'Enter a grid of counts with at least 2 rows and 2 columns (for example, 45, 35, 20 on row 1 and 28, 42, 30 on row 2).'
    );
  }

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new FriendlyFileError(
      'Chi-square requires at least 2 rows and 2 columns of counts (one row per line).'
    );
  }

  const grid: number[][] = [];
  for (let r = 0; r < lines.length; r++) {
    const line = lines[r];
    let cells: string[];
    if (line.includes('\t')) {
      cells = line.split('\t');
    } else if (line.includes(',')) {
      cells = line.split(',');
    } else if (line.includes(';')) {
      cells = line.split(';');
    } else if (line.includes('|')) {
      cells = line.split('|');
    } else {
      cells = line.split(/\s+/);
    }

    const rowValues: number[] = [];
    for (const rawCell of cells) {
      const cell = rawCell.trim();
      if (!cell) continue;
      if (!/^-?\d+(?:\.\d+)?$/.test(cell)) {
        throw new FriendlyFileError(
          `Row ${r + 1} contains non-numeric count "${cell}". Enter only non-negative numbers in the count grid.`
        );
      }
      const num = Number(cell);
      if (!Number.isFinite(num) || num < 0) {
        throw new FriendlyFileError(
          `Counts cannot be negative (found "${cell}" on row ${r + 1}).`
        );
      }
      rowValues.push(num);
    }

    if (rowValues.length < 2) {
      throw new FriendlyFileError(
        `Row ${r + 1} has fewer than 2 counts. Chi-square needs at least a 2×2 grid of counts.`
      );
    }
    grid.push(rowValues);
  }

  const expectedCols = grid[0].length;
  for (let r = 1; r < grid.length; r++) {
    if (grid[r].length !== expectedCols) {
      throw new FriendlyFileError(
        `Row ${r + 1} has ${grid[r].length} numbers, while row 1 has ${expectedCols}. Every row in the Chi-square grid must have the same number of columns.`
      );
    }
  }

  return grid;
}

// ============================================================================
// Descriptive Helpers
// ============================================================================

function computeMeanAndSampleVar(values: number[]): { mean: number; variance: number; sd: number } {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  let sumSq = 0;
  for (const v of values) {
    const d = v - mean;
    sumSq += d * d;
  }
  const variance = n > 1 ? sumSq / (n - 1) : 0;
  return { mean, variance, sd: Math.sqrt(variance) };
}

function fmtShortNum(v: number): string {
  if (!Number.isFinite(v)) return '—';
  if (Number.isInteger(v)) return formatIndianNumber(v);
  return Number(v.toFixed(4)).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

// ============================================================================
// The 5 Statistical Tests
// ============================================================================

export function runOneSampleTTest(
  values: number[],
  comparisonValue: number,
  groupLabel = 'Sample'
): StatTestResult {
  if (values.length < 2) {
    throw new FriendlyFileError('One-sample t-test needs at least 2 numeric values.');
  }
  if (!Number.isFinite(comparisonValue)) {
    throw new FriendlyFileError('Enter a valid numeric comparison value.');
  }

  const n = values.length;
  const { mean, sd } = computeMeanAndSampleVar(values);
  if (sd === 0) {
    throw new FriendlyFileError(
      'All values in the list are identical (zero spread), so a t-statistic cannot be computed.'
    );
  }

  const se = sd / Math.sqrt(n);
  const t = (mean - comparisonValue) / se;
  const df = n - 1;
  const pValue = studentTTwoTailedPValue(t, df);
  const formattedPValue = formatPValue(pValue);
  const significant = pValue < ALPHA_LEVEL;

  const def = STAT_TEST_DEFINITIONS['one-sample-t'];
  const verdictHeadline = significant
    ? `The difference from ${fmtShortNum(comparisonValue)} is statistically significant (${formattedPValue}) — unlikely to be due to chance alone.`
    : `No significant difference from ${fmtShortNum(comparisonValue)} found (${formattedPValue}) — this could easily be chance.`;

  const verdictBody = significant
    ? `The sample mean (${fmtShortNum(mean)}) is far enough from the target ${fmtShortNum(comparisonValue)} that random variation alone rarely produces a gap this large at α = 0.05 (two-tailed).`
    : `The gap between the sample mean (${fmtShortNum(mean)}) and ${fmtShortNum(comparisonValue)} falls within normal random variation at α = 0.05 (two-tailed).`;

  return {
    testId: 'one-sample-t',
    testName: def.label,
    alpha: ALPHA_LEVEL,
    tails: 'two-tailed',
    statisticLabel: 't',
    statistic: t,
    df,
    pValue,
    formattedPValue,
    significant,
    verdictHeadline,
    verdictBody,
    summaries: [
      {
        label: groupLabel,
        n,
        mean,
        sd,
        extra: `Target = ${fmtShortNum(comparisonValue)}`,
      },
    ],
    whatItDoesNotProve: def.whatItDoesNotProve,
  };
}

export function runWelchTwoSampleTTest(
  groupA: number[],
  groupB: number[],
  labels?: { a?: string; b?: string }
): StatTestResult {
  const labelA = labels?.a || 'Group A';
  const labelB = labels?.b || 'Group B';

  if (groupA.length < 2) {
    throw new FriendlyFileError(`${labelA} needs at least 2 numeric values.`);
  }
  if (groupB.length < 2) {
    throw new FriendlyFileError(`${labelB} needs at least 2 numeric values.`);
  }

  const nA = groupA.length;
  const nB = groupB.length;
  const statsA = computeMeanAndSampleVar(groupA);
  const statsB = computeMeanAndSampleVar(groupB);

  const termA = statsA.variance / nA;
  const termB = statsB.variance / nB;
  const seSquared = termA + termB;

  if (seSquared === 0) {
    throw new FriendlyFileError(
      'Both groups have zero spread (all values are identical inside each group), so Welch’s t-test cannot be computed.'
    );
  }

  const t = (statsA.mean - statsB.mean) / Math.sqrt(seSquared);
  const df =
    (seSquared * seSquared) /
    ((termA * termA) / (nA - 1) + (termB * termB) / (nB - 1));
  const pValue = studentTTwoTailedPValue(t, df);
  const formattedPValue = formatPValue(pValue);
  const significant = pValue < ALPHA_LEVEL;

  const def = STAT_TEST_DEFINITIONS['welch-t'];
  const verdictHeadline = significant
    ? `The difference is statistically significant (${formattedPValue}) — unlikely to be due to chance alone.`
    : `No significant difference found (${formattedPValue}) — this could easily be chance.`;

  const verdictBody = significant
    ? `${labelA} (mean ${fmtShortNum(statsA.mean)}) and ${labelB} (mean ${fmtShortNum(statsB.mean)}) differ more than expected from random sampling at α = 0.05 (two-tailed).`
    : `${labelA} (mean ${fmtShortNum(statsA.mean)}) and ${labelB} (mean ${fmtShortNum(statsB.mean)}) are close enough that sampling noise easily explains the gap at α = 0.05 (two-tailed).`;

  return {
    testId: 'welch-t',
    testName: def.label,
    alpha: ALPHA_LEVEL,
    tails: 'two-tailed',
    statisticLabel: 't',
    statistic: t,
    df,
    pValue,
    formattedPValue,
    significant,
    verdictHeadline,
    verdictBody,
    summaries: [
      { label: labelA, n: nA, mean: statsA.mean, sd: statsA.sd },
      { label: labelB, n: nB, mean: statsB.mean, sd: statsB.sd },
    ],
    whatItDoesNotProve: def.whatItDoesNotProve,
  };
}

export function runPairedTTest(
  before: number[],
  after: number[],
  labels?: { before?: string; after?: string }
): StatTestResult {
  const beforeLabel = labels?.before || 'Before';
  const afterLabel = labels?.after || 'After';

  if (before.length < 2 || after.length < 2) {
    throw new FriendlyFileError('Paired t-test needs at least 2 values in both Before and After lists.');
  }
  if (before.length !== after.length) {
    throw new FriendlyFileError(
      `${beforeLabel} has ${before.length} values while ${afterLabel} has ${after.length}. A paired t-test requires the exact same count of paired measurements.`
    );
  }

  const n = before.length;
  const diffs = after.map((val, idx) => val - before[idx]);
  const statsBefore = computeMeanAndSampleVar(before);
  const statsAfter = computeMeanAndSampleVar(after);
  const statsDiff = computeMeanAndSampleVar(diffs);

  if (statsDiff.sd === 0) {
    throw new FriendlyFileError(
      'Every Before-to-After difference is identical (zero variance in the differences), so a t-statistic cannot be computed.'
    );
  }

  const t = statsDiff.mean / (statsDiff.sd / Math.sqrt(n));
  const df = n - 1;
  const pValue = studentTTwoTailedPValue(t, df);
  const formattedPValue = formatPValue(pValue);
  const significant = pValue < ALPHA_LEVEL;

  const def = STAT_TEST_DEFINITIONS['paired-t'];
  const verdictHeadline = significant
    ? `The before-to-after difference is statistically significant (${formattedPValue}) — unlikely to be due to chance alone.`
    : `No significant before-to-after difference found (${formattedPValue}) — this could easily be chance.`;

  const sign = statsDiff.mean >= 0 ? '+' : '';
  const verdictBody = significant
    ? `Across ${n} pairs, the average change (${afterLabel} − ${beforeLabel}) is ${sign}${fmtShortNum(statsDiff.mean)}, which is unlikely under random chance at α = 0.05 (two-tailed).`
    : `Across ${n} pairs, the average change (${afterLabel} − ${beforeLabel}) of ${sign}${fmtShortNum(statsDiff.mean)} could easily occur by random variation at α = 0.05 (two-tailed).`;

  return {
    testId: 'paired-t',
    testName: def.label,
    alpha: ALPHA_LEVEL,
    tails: 'two-tailed',
    statisticLabel: 't',
    statistic: t,
    df,
    pValue,
    formattedPValue,
    significant,
    verdictHeadline,
    verdictBody,
    summaries: [
      { label: beforeLabel, n, mean: statsBefore.mean, sd: statsBefore.sd },
      { label: afterLabel, n, mean: statsAfter.mean, sd: statsAfter.sd },
      {
        label: `Change (${afterLabel} − ${beforeLabel})`,
        n,
        mean: statsDiff.mean,
        sd: statsDiff.sd,
      },
    ],
    whatItDoesNotProve: def.whatItDoesNotProve,
  };
}

export function runChiSquareIndependenceTest(grid: number[][]): StatTestResult {
  if (grid.length < 2) {
    throw new FriendlyFileError('Chi-square test needs at least 2 rows.');
  }
  const numCols = grid[0].length;
  if (numCols < 2) {
    throw new FriendlyFileError('Chi-square test needs at least 2 columns.');
  }
  for (let r = 0; r < grid.length; r++) {
    if (grid[r].length !== numCols) {
      throw new FriendlyFileError('Every row in the Chi-square count grid must have the same number of columns.');
    }
    for (let c = 0; c < numCols; c++) {
      if (!Number.isFinite(grid[r][c]) || grid[r][c] < 0) {
        throw new FriendlyFileError('All Chi-square table entries must be non-negative counts.');
      }
    }
  }

  const rowSums = grid.map((row) => row.reduce((a, b) => a + b, 0));
  const colSums = Array.from({ length: numCols }, (_, c) =>
    grid.reduce((acc, row) => acc + row[c], 0)
  );
  const grandTotal = rowSums.reduce((a, b) => a + b, 0);

  if (grandTotal <= 0) {
    throw new FriendlyFileError('The Chi-square table total must be greater than zero.');
  }
  if (rowSums.some((s) => s <= 0)) {
    throw new FriendlyFileError('Every row in the Chi-square table must sum to more than 0.');
  }
  if (colSums.some((s) => s <= 0)) {
    throw new FriendlyFileError('Every column in the Chi-square table must sum to more than 0.');
  }

  let chiSquare = 0;
  let lowExpectedCount = 0;
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < numCols; c++) {
      const expected = (rowSums[r] * colSums[c]) / grandTotal;
      if (expected < 5) lowExpectedCount++;
      const diff = grid[r][c] - expected;
      chiSquare += (diff * diff) / expected;
    }
  }

  const df = (grid.length - 1) * (numCols - 1);
  const pValue = chiSquareUpperPValue(chiSquare, df);
  const formattedPValue = formatPValue(pValue);
  const significant = pValue < ALPHA_LEVEL;

  const def = STAT_TEST_DEFINITIONS['chi-square'];
  const verdictHeadline = significant
    ? `The association is statistically significant (${formattedPValue}) — unlikely to be due to chance alone.`
    : `No significant association found (${formattedPValue}) — this could easily be chance.`;

  const verdictBody = significant
    ? `Observed counts across the ${grid.length}×${numCols} table differ enough from independent expectations to rule out chance alone at α = 0.05.`
    : `Differences across the ${grid.length}×${numCols} table are consistent with independent groups plus random chance at α = 0.05.`;

  const warningNote =
    lowExpectedCount > 0
      ? `Note: ${lowExpectedCount} cell${lowExpectedCount === 1 ? ' has' : 's have'} an expected count below 5, which can make asymptotic p-values slightly less exact on very small tables.`
      : undefined;

  return {
    testId: 'chi-square',
    testName: def.label,
    alpha: ALPHA_LEVEL,
    tails: 'two-tailed',
    statisticLabel: 'χ²',
    statistic: chiSquare,
    df,
    pValue,
    formattedPValue,
    significant,
    verdictHeadline,
    verdictBody,
    summaries: [
      {
        label: 'Table dimensions',
        n: grandTotal,
        extra: `${grid.length} rows × ${numCols} columns · Total count N = ${formatIndianNumber(grandTotal)}`,
      },
      {
        label: 'Row totals',
        n: grid.length,
        extra: rowSums.map((s, idx) => `Row ${idx + 1}: ${formatIndianNumber(s)}`).join(' · '),
      },
      {
        label: 'Column totals',
        n: numCols,
        extra: colSums.map((s, idx) => `Col ${idx + 1}: ${formatIndianNumber(s)}`).join(' · '),
      },
    ],
    whatItDoesNotProve: def.whatItDoesNotProve,
    warningNote,
  };
}

export function runPearsonCorrelationTest(
  xValues: number[],
  yValues: number[],
  labels?: { x?: string; y?: string }
): StatTestResult {
  const labelX = labels?.x || 'Series X';
  const labelY = labels?.y || 'Series Y';

  if (xValues.length !== yValues.length) {
    throw new FriendlyFileError(
      `${labelX} has ${xValues.length} values while ${labelY} has ${yValues.length}. Pearson correlation requires the exact same number of paired values.`
    );
  }
  if (xValues.length < 3) {
    throw new FriendlyFileError(
      'Pearson correlation needs at least 3 paired values (df = n − 2) to test statistical significance.'
    );
  }

  const n = xValues.length;
  const statsX = computeMeanAndSampleVar(xValues);
  const statsY = computeMeanAndSampleVar(yValues);

  let sumXY = 0;
  let sumXX = 0;
  let sumYY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xValues[i] - statsX.mean;
    const dy = yValues[i] - statsY.mean;
    sumXY += dx * dy;
    sumXX += dx * dx;
    sumYY += dy * dy;
  }

  if (sumXX === 0 || sumYY === 0) {
    throw new FriendlyFileError(
      'One of the series has zero spread (all values are identical), so Pearson correlation cannot be computed.'
    );
  }

  const rawR = sumXY / Math.sqrt(sumXX * sumYY);
  const r = Math.max(-1, Math.min(1, rawR));
  const df = n - 2;

  let tStat: number;
  let pValue: number;
  if (Math.abs(r) >= 1 - 1e-15) {
    tStat = r >= 0 ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
    pValue = 0;
  } else {
    tStat = r * Math.sqrt(df / (1 - r * r));
    pValue = studentTTwoTailedPValue(tStat, df);
  }

  const formattedPValue = formatPValue(pValue);
  const significant = pValue < ALPHA_LEVEL;
  const direction = r > 0.05 ? 'positive' : r < -0.05 ? 'negative' : 'near-zero';

  const def = STAT_TEST_DEFINITIONS.pearson;
  const verdictHeadline = significant
    ? `The ${direction} correlation (r = ${r.toFixed(4)}) is statistically significant (${formattedPValue}) — unlikely to be due to chance alone.`
    : `No significant linear correlation found (r = ${r.toFixed(4)}, ${formattedPValue}) — this could easily be chance.`;

  const verdictBody = significant
    ? `Across ${n} pairs, ${labelX} and ${labelY} show a clear linear relationship (r² = ${(r * r * 100).toFixed(1)}% shared variation) at α = 0.05 (two-tailed).`
    : `Across ${n} pairs, the linear link between ${labelX} and ${labelY} is weak enough that random chance could produce it at α = 0.05 (two-tailed).`;

  return {
    testId: 'pearson',
    testName: def.label,
    alpha: ALPHA_LEVEL,
    tails: 'two-tailed',
    statisticLabel: 'r',
    statistic: r,
    tStatistic: tStat,
    df,
    pValue,
    formattedPValue,
    significant,
    verdictHeadline,
    verdictBody,
    summaries: [
      { label: labelX, n, mean: statsX.mean, sd: statsX.sd },
      { label: labelY, n, mean: statsY.mean, sd: statsY.sd },
    ],
    whatItDoesNotProve: def.whatItDoesNotProve,
  };
}

export function formatStatTestAsText(result: StatTestResult): string {
  const statLine =
    result.statisticLabel === 'r'
      ? `Correlation (r):  ${result.statistic.toFixed(4)} (t = ${
          Number.isFinite(result.tStatistic) ? result.tStatistic!.toFixed(4) : '∞'
        })`
      : `Statistic (${result.statisticLabel}):     ${result.statistic.toFixed(4)}`;

  const lines = [
    `${result.testName} (α = ${result.alpha}, ${result.tails})`,
    '----------------------------------------',
    `Verdict:          ${result.verdictHeadline}`,
    statLine,
    `Degrees of freedom: ${result.df !== null ? (Number.isInteger(result.df) ? result.df : result.df.toFixed(2)) : '—'}`,
    `p-value:          ${result.formattedPValue}`,
    ...result.summaries.map((s) =>
      s.mean !== undefined
        ? `${s.label}: n = ${s.n}, mean = ${fmtShortNum(s.mean)}, SD = ${s.sd !== undefined ? fmtShortNum(s.sd) : '—'}${s.extra ? ` (${s.extra})` : ''}`
        : `${s.label}: ${s.extra ?? `n = ${s.n}`}`
    ),
    result.whatItDoesNotProve,
    '----------------------------------------',
    'Computed locally with AutoAnalyst (autooanalyst.vercel.app)',
  ];
  return lines.join('\n');
}
