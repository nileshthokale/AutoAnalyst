import { computeNumericStats, parseNumericText } from './cleaner';
import {
  computeNiceStep,
  formatAxisCompact,
  formatIndianNumber,
  formatMeasure,
  formatPercent,
  humanizeColumnName,
} from './formatters';
import { parsePastedTableText } from './parsers';
import type { ChartDataPoint, ChartSpec, ParsedDataset } from './types';
import { FriendlyFileError } from './uploadLimits';

export interface MiniToolNumericColumn {
  name: string;
  label: string;
  values: number[];
  isCurrency: boolean;
  isPercentage: boolean;
}

export interface MiniToolDataset {
  sourceLabel: string;
  numericColumns: MiniToolNumericColumn[];
  totalRows: number;
}

export interface DescriptiveStatsResult {
  count: number;
  sum: number;
  mean: number;
  median: number;
  mode: number[];
  modeFrequency: number;
  min: number;
  max: number;
  range: number;
  variance: number; // Sample variance (n - 1)
  stdDev: number; // Sample standard deviation (n - 1)
  populationVariance: number;
  populationStdDev: number;
  q1: number;
  q3: number;
  iqr: number;
  skewness: number | null;
}

export interface StandaloneBoxPlotResult {
  chart: ChartSpec;
  min: number;
  whiskerLow: number;
  q1: number;
  median: number;
  q3: number;
  whiskerHigh: number;
  max: number;
  iqr: number;
  lowerFence: number;
  upperFence: number;
  outliers: number[];
  count: number;
}

/**
 * Convert an uploaded or parsed multi-column dataset into selectable numeric columns
 * using the existing AutoAnalyst numeric parser.
 */
export function extractNumericColumnsFromDataset(dataset: ParsedDataset): MiniToolDataset {
  const numericColumns: MiniToolNumericColumn[] = [];

  for (const colName of dataset.columns) {
    const values: number[] = [];
    let currencyHits = 0;
    let percentHits = 0;

    for (const row of dataset.rows) {
      const parsed = parseNumericText(row[colName]);
      if (parsed !== null) {
        values.push(parsed.value);
        if (parsed.hasCurrency) currencyHits++;
        if (parsed.hasPercent) percentHits++;
      }
    }

    if (values.length >= 2) {
      const isCurrency =
        currencyHits >= Math.max(1, values.length * 0.2) ||
        /(?:price|amount|revenue|sales|salary|balance|cost|\binr\b|\brs\b|rupee|fee|profit|spend|budget)/i.test(
          colName
        );
      const isPercentage =
        !isCurrency &&
        (percentHits >= Math.max(1, values.length * 0.2) || /(?:pct|percent|rate|margin|ratio)/i.test(colName));

      numericColumns.push({
        name: colName,
        label: humanizeColumnName(colName),
        values,
        isCurrency,
        isPercentage,
      });
    }
  }

  if (numericColumns.length === 0) {
    throw new FriendlyFileError(
      'No numeric column with at least 2 numbers was found. Paste a list of numbers or a table with at least one numeric column.'
    );
  }

  return {
    sourceLabel: dataset.fileName,
    numericColumns,
    totalRows: dataset.rows.length,
  };
}

/**
 * Parse either a pasted multi-column table (Excel/Sheets/CSV) OR a plain single-series list
 * of numbers (comma-, newline-, semicolon-, or whitespace-separated, with an optional header label).
 */
export function parseMiniToolInput(rawText: string): MiniToolDataset {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    throw new FriendlyFileError(
      'Paste a list of numbers (e.g. 2, 4, 6, 8, 10) or a table copied from Excel or Google Sheets.'
    );
  }

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  // 1. Try multi-column table parsing first when there are >=3 lines with a consistent multi-column separator
  if (lines.length >= 3) {
    try {
      const firstLineTokens = lines[0].split(/[\t,;|]/).map((s) => s.trim());
      const firstLineAllNumeric =
        firstLineTokens.length >= 2 && firstLineTokens.every((t) => parseNumericText(t) !== null);
      if (!firstLineAllNumeric && firstLineTokens.length >= 2) {
        const tableDataset = parsePastedTableText(cleaned);
        return extractNumericColumnsFromDataset(tableDataset);
      }
    } catch {
      // Fall through to flexible single-series number list parser
    }
  }

  // 2. Flexible single-series numeric parser (optional text header on line 1, then numbers separated by commas/tabs/spaces/newlines)
  let columnName = 'Values';
  let bodyLines = lines;

  if (lines.length >= 2) {
    const firstTokens = lines[0].split(/[\t,;\s|]+/).filter(Boolean);
    const firstHasNumber = firstTokens.some((t) => parseNumericText(t) !== null);
    if (!firstHasNumber && lines[0].length <= 60) {
      columnName = lines[0].replace(/^["']|["']$/g, '').trim() || 'Values';
      bodyLines = lines.slice(1);
    }
  }

  const bodyText = bodyLines.join('\n');
  // Split carefully so Indian/Western thousand commas inside currency tokens like "₹1,200" stay intact when separated by newlines/tabs/semicolons
  const hasStructuredDelim = /[\t;|\n]/.test(bodyText);
  const rawTokens: string[] = [];

  if (hasStructuredDelim) {
    for (const line of bodyLines) {
      // If a single line has multiple plain numbers separated by commas (e.g. "2, 4, 6, 8, 10"), split by comma
      const lineHasCurrency = /[₹$€£]|rs\.?|inr/i.test(line);
      if (line.includes('\t')) {
        rawTokens.push(...line.split('\t'));
      } else if (line.includes(';')) {
        rawTokens.push(...line.split(';'));
      } else if (line.includes('|')) {
        rawTokens.push(...line.split('|'));
      } else if (!lineHasCurrency && line.includes(',')) {
        rawTokens.push(...line.split(','));
      } else if (!lineHasCurrency && /\s{1,}/.test(line) && line.split(/\s+/).every((t) => parseNumericText(t) !== null)) {
        rawTokens.push(...line.split(/\s+/));
      } else {
        rawTokens.push(line);
      }
    }
  } else {
    // Single-line input: e.g., "2, 4, 6, 8, 10" or "2 4 6 8 10"
    if (bodyText.includes(',')) {
      rawTokens.push(...bodyText.split(','));
    } else {
      rawTokens.push(...bodyText.split(/\s+/));
    }
  }

  const values: number[] = [];
  let currencyHits = 0;
  let percentHits = 0;

  for (const token of rawTokens) {
    const trimmed = token.trim();
    if (!trimmed) continue;
    const parsed = parseNumericText(trimmed);
    if (parsed !== null) {
      values.push(parsed.value);
      if (parsed.hasCurrency) currencyHits++;
      if (parsed.hasPercent) percentHits++;
    }
  }

  if (values.length < 2) {
    throw new FriendlyFileError(
      'Enter at least 2 numbers (separated by commas, spaces, or new lines), or paste a table with a numeric column.'
    );
  }

  const isCurrency =
    currencyHits >= Math.max(1, values.length * 0.2) ||
    /(?:price|amount|revenue|sales|salary|balance|cost|\binr\b|\brs\b|rupee)/i.test(columnName);
  const isPercentage =
    !isCurrency &&
    (percentHits >= Math.max(1, values.length * 0.2) || /(?:pct|percent|rate|margin)/i.test(columnName));

  return {
    sourceLabel: 'pasted-data',
    numericColumns: [
      {
        name: columnName,
        label: columnName === 'Values' ? 'Values' : humanizeColumnName(columnName),
        values,
        isCurrency,
        isPercentage,
      },
    ],
    totalRows: values.length,
  };
}

/**
 * Compute exact descriptive statistics using the existing AutoAnalyst numeric engine.
 * Variance and standard deviation use the standard sample formula (n - 1).
 */
export function computeDescriptiveStatistics(values: number[]): DescriptiveStatsResult {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length < 2) {
    throw new FriendlyFileError('At least 2 numeric values are required to compute statistics.');
  }

  const indexed = finite.map((val, rowIdx) => ({ rowIdx, val }));
  const core = computeNumericStats(indexed);
  if (!core) {
    throw new FriendlyFileError('Could not calculate statistics for this column.');
  }

  const n = finite.length;
  const mean = core.mean;
  const sumSqDiff = finite.reduce((acc, v) => acc + (v - mean) ** 2, 0);
  const populationVariance = sumSqDiff / n;
  const populationStdDev = Math.sqrt(populationVariance);
  const variance = n > 1 ? sumSqDiff / (n - 1) : 0;
  const stdDev = Math.sqrt(variance);
  const range = core.max - core.min;
  const iqr = core.q3 - core.q1;

  // Mode(s): values with the highest frequency (> 1). If all values occur once, mode is empty.
  const freq = new Map<number, number>();
  let maxFreq = 0;
  for (const v of finite) {
    const key = Number(v.toFixed(10));
    const next = (freq.get(key) ?? 0) + 1;
    freq.set(key, next);
    if (next > maxFreq) maxFreq = next;
  }
  const mode: number[] = [];
  if (maxFreq > 1) {
    for (const [val, count] of freq.entries()) {
      if (count === maxFreq) mode.push(val);
    }
    mode.sort((a, b) => a - b);
  }

  // Adjusted Fisher-Pearson sample skewness (matches Excel SKEW / SciPy skew(bias=False))
  let skewness: number | null = null;
  if (n >= 3) {
    if (stdDev === 0) {
      skewness = 0;
    } else {
      const m3Sum = finite.reduce((acc, v) => acc + ((v - mean) / stdDev) ** 3, 0);
      skewness = (n / ((n - 1) * (n - 2))) * m3Sum;
      if (Math.abs(skewness) < 1e-12) skewness = 0;
    }
  }

  return {
    count: n,
    sum: core.sum,
    mean,
    median: core.median,
    mode,
    modeFrequency: maxFreq,
    min: core.min,
    max: core.max,
    range,
    variance,
    stdDev,
    populationVariance,
    populationStdDev,
    q1: core.q1,
    q3: core.q3,
    iqr,
    skewness,
  };
}

/**
 * Format a numeric statistic cleanly without losing precision on small numbers or decimals.
 */
export function formatStatNumber(
  value: number,
  options?: { isCurrency?: boolean; isPercentage?: boolean; maxDecimals?: number }
): string {
  const maxDecimals = options?.maxDecimals ?? 4;
  if (!Number.isFinite(value)) return '—';
  if (options?.isCurrency) {
    return formatMeasure(value, { isCurrency: true, compact: false });
  }
  if (options?.isPercentage) {
    return `${Number(value.toFixed(2))}%`;
  }
  if (Number.isInteger(value)) {
    return formatIndianNumber(value);
  }
  const rounded = Number(value.toFixed(maxDecimals));
  return rounded.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

/**
 * Build plain-text copyable summary of the descriptive statistics table.
 */
export function formatDescriptiveStatsAsText(
  colLabel: string,
  stats: DescriptiveStatsResult,
  options?: { isCurrency?: boolean; isPercentage?: boolean }
): string {
  const fmt = (v: number) => formatStatNumber(v, options);
  const fmtPlain = (v: number) => formatStatNumber(v, { maxDecimals: 4 });
  const modeText =
    stats.mode.length === 0
      ? 'No repeated values'
      : `${stats.mode.slice(0, 5).map(fmt).join(', ')}${stats.mode.length > 5 ? '…' : ''} (${stats.modeFrequency}× each)`;
  const skewText = stats.skewness === null ? 'Needs at least 3 values' : fmtPlain(stats.skewness);

  const lines = [
    `Descriptive Statistics — ${colLabel}`,
    '----------------------------------------',
    `Count:                      ${formatIndianNumber(stats.count)}`,
    `Mean:                       ${fmt(stats.mean)}`,
    `Median:                     ${fmt(stats.median)}`,
    `Mode:                       ${modeText}`,
    `Minimum:                    ${fmt(stats.min)}`,
    `Maximum:                    ${fmt(stats.max)}`,
    `Range:                      ${fmt(stats.range)}`,
    `Variance (sample, n−1):     ${fmtPlain(stats.variance)}`,
    `Standard Deviation (n−1):   ${fmtPlain(stats.stdDev)}`,
    `Q1 (25th percentile):       ${fmt(stats.q1)}`,
    `Q3 (75th percentile):       ${fmt(stats.q3)}`,
    `IQR (Q3 − Q1):              ${fmt(stats.iqr)}`,
    `Skewness:                   ${skewText}`,
    '----------------------------------------',
    'Computed locally with AutoAnalyst (autooanalyst.vercel.app)',
  ];
  return lines.join('\n');
}

/**
 * Build an adjustable-bin Histogram ChartSpec compatible with InteractiveChartCard & chartPngExporter.
 */
export function buildCustomHistogramChart(
  col: MiniToolNumericColumn,
  requestedBins: number
): ChartSpec {
  const sorted = [...col.values].filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (sorted.length < 2) {
    throw new FriendlyFileError('At least 2 numbers are required to generate a histogram.');
  }

  const binCount = Math.max(3, Math.min(20, Math.round(requestedBins)));
  const minV = sorted[0];
  const maxV = sorted[sorted.length - 1];
  const rawSpan = maxV - minV;

  // Handle constant series cleanly
  let startEdge = minV;
  let binWidth = 1;
  if (rawSpan === 0) {
    startEdge = minV - Math.floor(binCount / 2);
    binWidth = 1;
  } else {
    const exactWidth = rawSpan / binCount;
    // Use clean nice step only when requestedBins is small enough that nice binning preserves exact requestedBins
    const nice = computeNiceStep(exactWidth);
    const niceStart = Math.floor(minV / nice) * nice;
    const niceEnd = niceStart + binCount * nice;
    if (niceEnd >= maxV && niceEnd - maxV < nice * 1.5) {
      startEdge = niceStart;
      binWidth = nice;
    } else {
      startEdge = minV;
      binWidth = exactWidth;
    }
  }

  const bins: ChartDataPoint[] = Array.from({ length: binCount }, (_, idx) => {
    const start = startEdge + idx * binWidth;
    const end = idx === binCount - 1 ? Math.max(start + binWidth, maxV) : start + binWidth;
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
      label: `${fullStart} – ${fullEnd}`,
      shortLabel: binCount <= 8 ? `${compactStart}–${compactEnd}` : compactStart,
      value: 0,
      meta: '',
    };
  });

  for (const v of sorted) {
    const rawIdx = binWidth > 0 ? Math.floor((v - startEdge) / binWidth) : 0;
    const idx = Math.min(binCount - 1, Math.max(0, rawIdx));
    bins[idx].value += 1;
  }

  for (const b of bins) {
    b.meta = `${formatPercent((b.value / sorted.length) * 100)} of values`;
  }

  return {
    id: `mini-hist-${col.name}-${binCount}`,
    kind: 'histogram',
    title: `Distribution of ${col.label}`,
    subtitle: `${formatIndianNumber(sorted.length)} values grouped into ${binCount} equal-width bins`,
    xLabel: col.label,
    yLabel: 'Frequency',
    isCurrencyX: col.isCurrency,
    data: bins,
    basis: `Computed across ${formatIndianNumber(sorted.length)} values (${binCount} bins)`,
    entityNoun: 'values',
  };
}

/**
 * Build a standalone Box Plot ChartSpec + full Tukey 1.5×IQR summary & outlier list.
 */
export function buildStandaloneBoxPlotChart(col: MiniToolNumericColumn): StandaloneBoxPlotResult {
  const sorted = [...col.values].filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (sorted.length < 2) {
    throw new FriendlyFileError('At least 2 numbers are required to generate a box plot.');
  }

  const core = computeNumericStats(sorted.map((val, rowIdx) => ({ rowIdx, val })));
  if (!core) {
    throw new FriendlyFileError('Could not calculate quartiles for this column.');
  }

  const q1 = core.q1;
  const median = core.median;
  const q3 = core.q3;
  const iqr = Math.max(0, q3 - q1);
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;

  const inFence = sorted.filter((v) => v >= lowerFence && v <= upperFence);
  const whiskerLow = inFence.length > 0 ? inFence[0] : sorted[0];
  const whiskerHigh = inFence.length > 0 ? inFence[inFence.length - 1] : sorted[sorted.length - 1];
  const allOutliers = sorted.filter((v) => v < lowerFence || v > upperFence);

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

  const chart: ChartSpec = {
    id: `mini-boxplot-${col.name}`,
    kind: 'box_plot',
    title: `Spread & Outliers of ${col.label}`,
    subtitle: `Quartiles, 1.5×IQR whisker range, and ${formatIndianNumber(allOutliers.length)} flagged ${allOutliers.length === 1 ? 'outlier' : 'outliers'}`,
    xLabel: col.label,
    yLabel: col.label,
    isCurrencyX: col.isCurrency,
    isCurrencyY: col.isCurrency,
    isPercentageY: col.isPercentage,
    data: [
      { label: 'Min whisker', value: whiskerLow, meta: `Lowest typical value (${fmtVal(whiskerLow)})` },
      { label: 'Q1 (25%)', value: q1, meta: `25% of values fall below ${fmtVal(q1)}` },
      { label: 'Median (50%)', value: median, meta: `Middle value across ${formatIndianNumber(sorted.length)} values` },
      { label: 'Q3 (75%)', value: q3, meta: `75% of values fall below ${fmtVal(q3)}` },
      { label: 'Max whisker', value: whiskerHigh, meta: `Upper typical fence (${fmtVal(whiskerHigh)})` },
      ...(allOutliers.length > 0
        ? [
            {
              label: 'Peak outlier',
              value: sorted[sorted.length - 1],
              meta: `${formatIndianNumber(allOutliers.length)} total outliers`,
            },
          ]
        : []),
    ],
    boxPlot: {
      min: sorted[0],
      whiskerLow,
      q1,
      median,
      q3,
      whiskerHigh,
      max: sorted[sorted.length - 1],
      iqr,
      outliers: plottedOutliers,
      outlierCount: allOutliers.length,
      count: sorted.length,
    },
    basis: `Computed across ${formatIndianNumber(sorted.length)} values (Tukey 1.5×IQR rule)`,
    entityNoun: 'values',
  };

  return {
    chart,
    min: sorted[0],
    whiskerLow,
    q1,
    median,
    q3,
    whiskerHigh,
    max: sorted[sorted.length - 1],
    iqr,
    lowerFence,
    upperFence,
    outliers: allOutliers,
    count: sorted.length,
  };
}

/* ------------------------------------------------------------------ */
/* Correlation coefficient + linear regression (paired columns)        */
/* ------------------------------------------------------------------ */

export interface CorrelationResult {
  pairs: number;
  r: number;
  rSquared: number;
  covariance: number; // Sample covariance (n - 1)
  meanX: number;
  meanY: number;
  stdDevX: number; // Sample standard deviation (n - 1)
  stdDevY: number;
  strength: 'very strong' | 'strong' | 'moderate' | 'weak' | 'very weak';
  direction: 'positive' | 'negative' | 'none';
  verdict: string;
}

export interface LinearRegressionResult {
  pairs: number;
  slope: number;
  intercept: number;
  r: number;
  rSquared: number;
  meanX: number;
  meanY: number;
  equation: string;
  verdict: string;
}

function pairValues(
  xValues: number[],
  yValues: number[],
  xLabel: string,
  yLabel: string
): { xs: number[]; ys: number[] } {
  const xs = xValues.filter((v) => Number.isFinite(v));
  const ys = yValues.filter((v) => Number.isFinite(v));
  const n = Math.min(xs.length, ys.length);
  if (n < 3) {
    throw new FriendlyFileError(
      `At least 3 paired values are required. ${xLabel} has ${xs.length} values and ${yLabel} has ${ys.length} — paste a two-column table or upload a file with two numeric columns.`
    );
  }
  return { xs: xs.slice(0, n), ys: ys.slice(0, n) };
}

function pairedSums(xs: number[], ys: number[]) {
  const n = xs.length;
  const meanX = xs.reduce((a, v) => a + v, 0) / n;
  const meanY = ys.reduce((a, v) => a + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  return { n, meanX, meanY, sxy, sxx, syy };
}

function correlationStrength(absR: number): CorrelationResult['strength'] {
  if (absR >= 0.9) return 'very strong';
  if (absR >= 0.7) return 'strong';
  if (absR >= 0.5) return 'moderate';
  if (absR >= 0.3) return 'weak';
  return 'very weak';
}

/**
 * Pearson correlation coefficient between two paired numeric columns.
 * Pairs are matched by row order; extra values in the longer column are ignored.
 */
export function computeCorrelation(
  xValues: number[],
  yValues: number[],
  xLabel = 'X',
  yLabel = 'Y'
): CorrelationResult {
  const { xs, ys } = pairValues(xValues, yValues, xLabel, yLabel);
  const { n, meanX, meanY, sxy, sxx, syy } = pairedSums(xs, ys);
  if (sxx === 0 || syy === 0) {
    const constantLabel = sxx === 0 ? xLabel : yLabel;
    throw new FriendlyFileError(
      `${constantLabel} never changes (every value is the same), so correlation cannot be calculated. Pick a column whose values vary.`
    );
  }
  const r = sxy / Math.sqrt(sxx * syy);
  const strength = correlationStrength(Math.abs(r));
  const direction: CorrelationResult['direction'] = r > 0.001 ? 'positive' : r < -0.001 ? 'negative' : 'none';
  const verdict =
    direction === 'none'
      ? `There is almost no straight-line relationship between ${xLabel} and ${yLabel} (r = ${formatStatNumber(r, { maxDecimals: 3 })}). Knowing one tells you almost nothing about the other.`
      : `There is a ${strength} ${direction} relationship between ${xLabel} and ${yLabel} (r = ${formatStatNumber(r, { maxDecimals: 3 })}): as ${xLabel} goes up, ${yLabel} tends to go ${direction === 'positive' ? 'up' : 'down'}. Correlation alone does not prove that one causes the other.`;
  return {
    pairs: n,
    r,
    rSquared: r * r,
    covariance: sxy / (n - 1),
    meanX,
    meanY,
    stdDevX: Math.sqrt(sxx / (n - 1)),
    stdDevY: Math.sqrt(syy / (n - 1)),
    strength,
    direction,
    verdict,
  };
}

/**
 * Ordinary least-squares linear regression of Y on X: ŷ = intercept + slope × x.
 */
export function computeLinearRegression(
  xValues: number[],
  yValues: number[],
  xLabel = 'X',
  yLabel = 'Y'
): LinearRegressionResult {
  const { xs, ys } = pairValues(xValues, yValues, xLabel, yLabel);
  const { n, meanX, meanY, sxy, sxx, syy } = pairedSums(xs, ys);
  if (sxx === 0) {
    throw new FriendlyFileError(
      `${xLabel} never changes (every value is the same), so a regression line cannot be fitted. Pick an X column whose values vary.`
    );
  }
  if (syy === 0) {
    throw new FriendlyFileError(
      `${yLabel} never changes (every value is the same), so there is nothing to predict. Pick a Y column whose values vary.`
    );
  }
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  const r = sxy / Math.sqrt(sxx * syy);
  const sign = intercept < 0 ? '−' : '+';
  const equation = `ŷ = ${formatStatNumber(slope, { maxDecimals: 4 })}x ${sign} ${formatStatNumber(Math.abs(intercept), { maxDecimals: 4 })}`;
  const pct = formatStatNumber(r * r * 100, { maxDecimals: 1 });
  const verdict = `For every 1-unit increase in ${xLabel}, ${yLabel} changes by about ${formatStatNumber(slope, { maxDecimals: 4 })} on average. The line explains ${pct}% of the variation in ${yLabel} (R² = ${formatStatNumber(r * r, { maxDecimals: 3 })}), so predictions from it are ${r * r >= 0.7 ? 'fairly reliable inside the range of your data' : r * r >= 0.4 ? 'rough guides, not exact answers' : 'weak — treat them with caution'}.`;
  return {
    pairs: n,
    slope,
    intercept,
    r,
    rSquared: r * r,
    meanX,
    meanY,
    equation,
    verdict,
  };
}

/**
 * Scatter ChartSpec for two paired columns, compatible with InteractiveChartCard.
 * Points are capped for rendering; statistics always use every pair.
 */
export function buildPairedScatterChart(
  xCol: MiniToolNumericColumn,
  yCol: MiniToolNumericColumn,
  options: { id: string; title: string; subtitle: string; trendSlope: number; basis: string }
): ChartSpec {
  const n = Math.min(xCol.values.length, yCol.values.length);
  const MAX_POINTS = 600;
  const stride = n > MAX_POINTS ? Math.ceil(n / MAX_POINTS) : 1;
  const data: ChartDataPoint[] = [];
  for (let i = 0; i < n; i += stride) {
    const vx = xCol.values[i];
    const vy = yCol.values[i];
    if (!Number.isFinite(vx) || !Number.isFinite(vy)) continue;
    data.push({
      label: `${xCol.label}: ${formatMeasure(vx, { isCurrency: xCol.isCurrency, isPercentage: xCol.isPercentage })}`,
      value: vy,
      x: vx,
      y: vy,
      meta: `${yCol.label}: ${formatMeasure(vy, { isCurrency: yCol.isCurrency, isPercentage: yCol.isPercentage })}`,
    });
  }
  return {
    id: options.id,
    kind: 'scatter',
    title: options.title,
    subtitle: options.subtitle,
    xLabel: xCol.label,
    yLabel: yCol.label,
    isCurrencyX: xCol.isCurrency,
    isCurrencyY: yCol.isCurrency,
    data,
    trendSlope: options.trendSlope,
    basis: options.basis,
    entityNoun: 'pairs',
  };
}

export function formatCorrelationAsText(
  xLabel: string,
  yLabel: string,
  result: CorrelationResult
): string {
  const lines = [
    `Correlation — ${xLabel} vs ${yLabel}`,
    '----------------------------------------',
    `Paired values (n):          ${formatIndianNumber(result.pairs)}`,
    `Correlation (r):            ${formatStatNumber(result.r, { maxDecimals: 4 })}`,
    `R²:                         ${formatStatNumber(result.rSquared, { maxDecimals: 4 })}`,
    `Strength:                   ${result.strength} ${result.direction}`,
    `Covariance (sample):        ${formatStatNumber(result.covariance, { maxDecimals: 4 })}`,
    `Mean of ${xLabel}: ${formatStatNumber(result.meanX, { maxDecimals: 4 })}`,
    `Mean of ${yLabel}: ${formatStatNumber(result.meanY, { maxDecimals: 4 })}`,
    '----------------------------------------',
    result.verdict,
    'Computed locally with AutoAnalyst (autooanalyst.vercel.app)',
  ];
  return lines.join('\n');
}

export function formatRegressionAsText(
  xLabel: string,
  yLabel: string,
  result: LinearRegressionResult
): string {
  const lines = [
    `Linear Regression — ${yLabel} from ${xLabel}`,
    '----------------------------------------',
    `Paired values (n):          ${formatIndianNumber(result.pairs)}`,
    `Equation:                   ${result.equation}`,
    `Slope:                      ${formatStatNumber(result.slope, { maxDecimals: 4 })}`,
    `Intercept:                  ${formatStatNumber(result.intercept, { maxDecimals: 4 })}`,
    `Correlation (r):            ${formatStatNumber(result.r, { maxDecimals: 4 })}`,
    `R²:                         ${formatStatNumber(result.rSquared, { maxDecimals: 4 })}`,
    '----------------------------------------',
    result.verdict,
    'Computed locally with AutoAnalyst (autooanalyst.vercel.app)',
  ];
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Mean / median / mode + standard deviation steps (single column)     */
/* ------------------------------------------------------------------ */

export interface MeanMedianModeResult {
  count: number;
  sum: number;
  mean: number;
  median: number;
  mode: number[];
  modeFrequency: number;
  min: number;
  max: number;
  range: number;
  sorted: number[];
  frequencies: { value: number; count: number }[];
}

export function computeMeanMedianMode(values: number[]): MeanMedianModeResult {
  const stats = computeDescriptiveStatistics(values);
  const sorted = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const freq = new Map<number, number>();
  for (const v of sorted) {
    const key = Number(v.toFixed(10));
    freq.set(key, (freq.get(key) ?? 0) + 1);
  }
  const frequencies = [...freq.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value - b.value);
  return {
    count: stats.count,
    sum: stats.sum,
    mean: stats.mean,
    median: stats.median,
    mode: stats.mode,
    modeFrequency: stats.modeFrequency,
    min: stats.min,
    max: stats.max,
    range: stats.range,
    sorted,
    frequencies,
  };
}

export function formatMeanMedianModeAsText(
  colLabel: string,
  result: MeanMedianModeResult,
  options?: { isCurrency?: boolean; isPercentage?: boolean }
): string {
  const fmt = (v: number) => formatStatNumber(v, options);
  const modeText =
    result.mode.length === 0
      ? 'No repeated values'
      : `${result.mode.map(fmt).join(', ')} (${result.modeFrequency}× each)`;
  const lines = [
    `Mean, Median & Mode — ${colLabel}`,
    '----------------------------------------',
    `Count (n):                  ${formatIndianNumber(result.count)}`,
    `Sum:                        ${fmt(result.sum)}`,
    `Mean (average):             ${fmt(result.mean)}`,
    `Median (middle value):      ${fmt(result.median)}`,
    `Mode (most frequent):       ${modeText}`,
    `Minimum:                    ${fmt(result.min)}`,
    `Maximum:                    ${fmt(result.max)}`,
    `Range:                      ${fmt(result.range)}`,
    '----------------------------------------',
    'Computed locally with AutoAnalyst (autooanalyst.vercel.app)',
  ];
  return lines.join('\n');
}

export interface StdDevStepRow {
  value: number;
  deviation: number;
  squared: number;
}

export interface StdDevStepsResult {
  count: number;
  mean: number;
  rows: StdDevStepRow[];
  sumSqDiff: number;
  sampleVariance: number;
  sampleStdDev: number;
  populationVariance: number;
  populationStdDev: number;
}

/**
 * Step-by-step standard deviation working: each value, its distance from
 * the mean, and that distance squared. Rows are capped for display;
 * totals always use every value.
 */
export function buildStdDevSteps(values: number[], maxRows = 50): StdDevStepsResult {
  const stats = computeDescriptiveStatistics(values);
  const finite = values.filter((v) => Number.isFinite(v));
  const rows = finite.slice(0, maxRows).map((value) => {
    const deviation = value - stats.mean;
    return { value, deviation, squared: deviation * deviation };
  });
  const sumSqDiff = finite.reduce((acc, v) => acc + (v - stats.mean) ** 2, 0);
  return {
    count: stats.count,
    mean: stats.mean,
    rows,
    sumSqDiff,
    sampleVariance: stats.variance,
    sampleStdDev: stats.stdDev,
    populationVariance: stats.populationVariance,
    populationStdDev: stats.populationStdDev,
  };
}

export function formatStdDevAsText(
  colLabel: string,
  result: StdDevStepsResult,
  mode: 'sample' | 'population',
  options?: { isCurrency?: boolean; isPercentage?: boolean }
): string {
  const fmt = (v: number) => formatStatNumber(v, options);
  const fmtPlain = (v: number) => formatStatNumber(v, { maxDecimals: 4 });
  const variance = mode === 'sample' ? result.sampleVariance : result.populationVariance;
  const stdDev = mode === 'sample' ? result.sampleStdDev : result.populationStdDev;
  const lines = [
    `Standard Deviation — ${colLabel} (${mode})`,
    '----------------------------------------',
    `Count (n):                  ${formatIndianNumber(result.count)}`,
    `Mean:                       ${fmt(result.mean)}`,
    `Sum of squared differences: ${fmtPlain(result.sumSqDiff)}`,
    `Variance (${mode}): ${fmtPlain(variance)}`,
    `Standard Deviation (${mode}): ${fmtPlain(stdDev)}`,
    '----------------------------------------',
    'Computed locally with AutoAnalyst (autooanalyst.vercel.app)',
  ];
  return lines.join('\n');
}
