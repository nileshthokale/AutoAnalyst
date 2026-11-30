import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCustomHistogramChart,
  buildStandaloneBoxPlotChart,
  computeDescriptiveStatistics,
  formatDescriptiveStatsAsText,
  parseMiniToolInput,
} from './miniTools';
import { getSeoMetaForRoute, parsePublicRoute } from './routes';
import {
  STAT_TEST_EXAMPLES,
  chiSquareUpperPValue,
  formatStatTestAsText,
  parseChiSquareGrid,
  parseScalarNumber,
  parseStatNumberList,
  runChiSquareIndependenceTest,
  runOneSampleTTest,
  runPairedTTest,
  runPearsonCorrelationTest,
  runWelchTwoSampleTTest,
  studentTTwoTailedPValue,
} from './statTests';
import { FriendlyFileError } from './uploadLimits';

test('Descriptive statistics calculator matches exact math for 2, 4, 6, 8, 10', () => {
  const parsed = parseMiniToolInput('2, 4, 6, 8, 10');
  assert.equal(parsed.numericColumns.length, 1);
  assert.deepEqual(parsed.numericColumns[0].values, [2, 4, 6, 8, 10]);

  const stats = computeDescriptiveStatistics(parsed.numericColumns[0].values);
  assert.equal(stats.count, 5);
  assert.equal(stats.mean, 6);
  assert.equal(stats.median, 6);
  assert.deepEqual(stats.mode, []);
  assert.equal(stats.min, 2);
  assert.equal(stats.max, 10);
  assert.equal(stats.range, 8);
  assert.equal(stats.variance, 10);
  assert.ok(Math.abs(stats.stdDev - Math.sqrt(10)) < 1e-10, `Expected ~3.1623, got ${stats.stdDev}`);
  assert.equal(Number(stats.stdDev.toFixed(2)), 3.16);
  assert.equal(stats.q1, 4);
  assert.equal(stats.q3, 8);
  assert.equal(stats.iqr, 4);
  assert.equal(stats.skewness, 0);

  const text = formatDescriptiveStatsAsText('Test Series', stats);
  assert.ok(text.includes('Mean:'));
  assert.ok(text.includes('3.1623'));
  assert.ok(text.includes('No repeated values'));
});

test('Mini-tool parser handles multi-column TSV, Indian rupee currency values, and rejects invalid input safely', () => {
  const tsv = [
    'Order\tPrice_INR\tQuantity',
    'A1\t₹1,200/-\t2',
    'A2\t₹2,500/-\t5',
    'A3\t₹1,200/-\t2',
    'A4\t₹18,000/-\t1',
  ].join('\n');

  const ds = parseMiniToolInput(tsv);
  assert.equal(ds.numericColumns.length, 2);
  assert.equal(ds.numericColumns[0].name, 'Price_INR');
  assert.equal(ds.numericColumns[0].isCurrency, true);
  assert.deepEqual(ds.numericColumns[0].values, [1200, 2500, 1200, 18000]);

  const stats = computeDescriptiveStatistics(ds.numericColumns[0].values);
  assert.deepEqual(stats.mode, [1200]);
  assert.equal(stats.modeFrequency, 2);
  assert.ok(stats.skewness !== null && stats.skewness > 0, 'Expected positive skewness for right-skewed prices');

  assert.throws(() => parseMiniToolInput(''), FriendlyFileError);
  assert.throws(() => parseMiniToolInput('apple, banana, cherry'), FriendlyFileError);
  assert.throws(() => parseMiniToolInput('42'), FriendlyFileError);
});

test('Histogram maker respects adjustable bin count and preserves exact total frequency', () => {
  const nums30 = Array.from({ length: 30 }, (_, i) => 10 + i * 3 + (i % 4));
  const parsed = parseMiniToolInput(nums30.join(', '));
  const col = parsed.numericColumns[0];

  const hist5 = buildCustomHistogramChart(col, 5);
  assert.equal(hist5.kind, 'histogram');
  assert.equal(hist5.data.length, 5);
  assert.equal(
    hist5.data.reduce((s, d) => s + d.value, 0),
    30
  );

  const hist12 = buildCustomHistogramChart(col, 12);
  assert.equal(hist12.data.length, 12);
  assert.equal(
    hist12.data.reduce((s, d) => s + d.value, 0),
    30
  );
});

test('Box plot maker computes Tukey 1.5xIQR whiskers and lists exact outliers', () => {
  const values = [10, 11, 12, 12, 13, 14, 14, 15, 16, 17, 18, 95, 120];
  const parsed = parseMiniToolInput(values.join('\n'));
  const bp = buildStandaloneBoxPlotChart(parsed.numericColumns[0]);

  assert.equal(bp.chart.kind, 'box_plot');
  assert.equal(bp.count, values.length);
  assert.equal(bp.median, 14);
  assert.deepEqual(bp.outliers, [95, 120]);
  assert.equal(bp.chart.boxPlot?.outlierCount, 2);
});

test('Public SEO route parser and per-page metadata match all 8 public SEO URLs exactly', () => {
  const expected: [string, string, string][] = [
    [
      '/tools/histogram-maker',
      'Histogram Maker — Free Online Histogram Generator',
      'Free online histogram maker. Paste or upload your data, choose bins and download a clean histogram as PNG. No sign-up, no coding — runs in your browser.',
    ],
    [
      '/tools/box-plot-maker',
      'Box Plot Maker — Free Online Box Plot Generator',
      'Free online box plot maker. Paste or upload data to get median, quartiles, IQR and outliers instantly, and download the chart as PNG. No sign-up needed.',
    ],
    [
      '/tools/descriptive-statistics-calculator',
      'Descriptive Statistics Calculator — Mean, Median, SD Online',
      'Free descriptive statistics calculator. Paste or upload data to get mean, median, mode, standard deviation, variance and quartiles instantly. No sign-up, works in your browser.',
    ],
    [
      '/tools/statistical-test-calculator',
      'Statistical Test Calculator — t-Test, Chi-Square & Correlation Online',
      'Free online statistical test calculator. Run one-sample t-test, Welch two-sample t-test',
    ],
    ['/guides', 'Data Analysis Guides — AutoAnalyst', 'Plain-language guides'],
    [
      '/guides/how-to-analyze-csv-file-online',
      'How to Analyze a CSV File Online (Free, No Coding)',
      '5 clear steps',
    ],
    [
      '/guides/how-to-clean-messy-excel-data',
      'How to Clean Messy Excel Data: Duplicates, Blanks, ₹ Amounts & Dates',
      '6 most common Excel data messes',
    ],
    [
      '/guides/what-is-exploratory-data-analysis',
      "What Is Exploratory Data Analysis (EDA)? A Beginner's Guide",
      'exploratory data analysis (EDA)',
    ],
  ];

  for (const [path, title, descNeedle] of expected) {
    const route = parsePublicRoute(path);
    assert.notEqual(route.kind, 'app', `Expected non-app route for ${path}`);
    assert.notEqual(route.kind, 'not-found', `Expected valid route for ${path}`);
    const meta = getSeoMetaForRoute(route);
    assert.equal(meta.title, title);
    assert.ok(meta.description.includes(descNeedle), `Meta description mismatch for ${path}: ${meta.description}`);
    assert.equal(meta.canonicalPath, path);
  }

  assert.equal(parsePublicRoute('/').kind, 'app');

  const loginRoute = parsePublicRoute('/login');
  assert.equal(loginRoute.kind, 'login');
  const loginMeta = getSeoMetaForRoute(loginRoute);
  assert.equal(loginMeta.title, 'Sign in — AutoAnalyst');
  assert.ok(loginMeta.robots?.includes('noindex'));

  const resetRoute = parsePublicRoute('/reset-password');
  assert.equal(resetRoute.kind, 'not-found');
  const resetMeta = getSeoMetaForRoute(resetRoute);
  assert.equal(resetMeta.title, 'Page not found — AutoAnalyst');
  assert.ok(resetMeta.robots?.includes('noindex'));

  const missing = parsePublicRoute('/this-page-does-not-exist');
  assert.equal(missing.kind, 'not-found');
  const missingMeta = getSeoMetaForRoute(missing);
  assert.equal(missingMeta.title, 'Page not found — AutoAnalyst');
  assert.ok(missingMeta.robots?.includes('noindex'));

  assert.equal(parsePublicRoute('/tools/unknown-tool').kind, 'not-found');
  assert.equal(parsePublicRoute('/guides/does-not-exist').kind, 'not-found');
});

test('Special distribution p-values match standard Student-t and Chi-square reference tables', () => {
  // Known Student t two-tailed critical values at α = 0.05 and α = 0.01
  assert.ok(Math.abs(studentTTwoTailedPValue(2.22813885, 10) - 0.05) < 1e-6);
  assert.ok(Math.abs(studentTTwoTailedPValue(3.24983554, 9) - 0.01) < 1e-6);
  assert.ok(Math.abs(studentTTwoTailedPValue(2.0002978, 60) - 0.05) < 1e-6);

  // Known Chi-square critical values at α = 0.05
  assert.ok(Math.abs(chiSquareUpperPValue(3.84145882, 1) - 0.05) < 1e-6);
  assert.ok(Math.abs(chiSquareUpperPValue(5.99146455, 2) - 0.05) < 1e-6);
  assert.ok(Math.abs(chiSquareUpperPValue(9.48772904, 4) - 0.05) < 1e-6);
});

test('One-sample t-test matches reference math and worked example', () => {
  // Worked example: delivery times vs 30
  const vals = parseStatNumberList(STAT_TEST_EXAMPLES.oneSampleList);
  const mu0 = parseScalarNumber(STAT_TEST_EXAMPLES.oneSampleComparison);
  const worked = runOneSampleTTest(vals, mu0);
  assert.equal(worked.df, 9);
  assert.ok(Math.abs(worked.statistic - 3.85714286) < 1e-5);
  assert.ok(Math.abs(worked.pValue - 0.0038639) < 1e-5);
  assert.equal(worked.formattedPValue, 'p = 0.0039');
  assert.equal(worked.significant, true);

  // Exact analytical reference: [10, 12, 9, 11, 13] vs 10 -> t = sqrt(2), df = 4, p = 0.23019964
  const ns = runOneSampleTTest([10, 12, 9, 11, 13], 10);
  assert.equal(ns.df, 4);
  assert.ok(Math.abs(ns.statistic - Math.SQRT2) < 1e-6);
  assert.ok(Math.abs(ns.pValue - 0.23019964) < 1e-5);
  assert.equal(ns.significant, false);
});

test('Welch two-sample t-test matches reference math and worked example', () => {
  const gA = parseStatNumberList(STAT_TEST_EXAMPLES.welchGroupA);
  const gB = parseStatNumberList(STAT_TEST_EXAMPLES.welchGroupB);
  const worked = runWelchTwoSampleTTest(gA, gB);
  assert.ok(Math.abs(worked.statistic - -4.975196) < 1e-5);
  assert.ok(Math.abs((worked.df ?? 0) - 14.467467) < 1e-5);
  assert.ok(Math.abs(worked.pValue - 0.00018483) < 1e-5);
  assert.equal(worked.formattedPValue, 'p = 0.0002');
  assert.equal(worked.significant, true);

  // Reference: [12, 14, 15, 13, 16] vs [13, 15, 14, 17, 15, 16]
  const ref = runWelchTwoSampleTTest([12, 14, 15, 13, 16], [13, 15, 14, 17, 15, 16]);
  assert.ok(Math.abs(ref.statistic - -1.095445) < 1e-5);
  assert.ok(Math.abs((ref.df ?? 0) - 8.196721) < 1e-5);
  assert.ok(Math.abs(ref.pValue - 0.30446225) < 1e-5);
  assert.equal(ref.significant, false);
});

test('Paired t-test matches reference math and worked example', () => {
  const before = parseStatNumberList(STAT_TEST_EXAMPLES.pairedBefore);
  const after = parseStatNumberList(STAT_TEST_EXAMPLES.pairedAfter);
  const worked = runPairedTTest(before, after);
  assert.equal(worked.df, 7);
  assert.ok(Math.abs(worked.statistic - 6.517341) < 1e-5);
  assert.ok(Math.abs(worked.pValue - 0.00032873) < 1e-5);
  assert.equal(worked.formattedPValue, 'p = 0.0003');
  assert.equal(worked.significant, true);

  // Reference: [80, 82, 78, 85, 79, 81] -> [83, 84, 79, 88, 78, 85]
  const ref = runPairedTTest([80, 82, 78, 85, 79, 81], [83, 84, 79, 88, 78, 85]);
  assert.equal(ref.df, 5);
  assert.ok(Math.abs(ref.statistic - 2.738613) < 1e-5);
  assert.ok(Math.abs(ref.pValue - 0.0408594) < 1e-5);
  assert.equal(ref.significant, true);
});

test('Chi-square test of independence handles comma, space, and tab grids and matches reference math', () => {
  const workedGrid = parseChiSquareGrid(STAT_TEST_EXAMPLES.chiSquareGrid);
  const worked = runChiSquareIndependenceTest(workedGrid);
  assert.equal(worked.df, 2);
  assert.ok(Math.abs(worked.statistic - 6.595268) < 1e-5);
  assert.ok(Math.abs(worked.pValue - 0.03697054) < 1e-5);
  assert.equal(worked.formattedPValue, 'p = 0.0370');
  assert.equal(worked.significant, true);

  // Exact analytical 2x2 grid [[10, 20], [20, 10]] (tab-separated & space-separated)
  const tabGrid = parseChiSquareGrid('10\t20\n20\t10');
  const spaceGrid = parseChiSquareGrid('10 20\n20 10');
  assert.deepEqual(tabGrid, spaceGrid);
  const ref = runChiSquareIndependenceTest(spaceGrid);
  assert.equal(ref.df, 1);
  assert.ok(Math.abs(ref.statistic - 6.666667) < 1e-5);
  assert.ok(Math.abs(ref.pValue - 0.00982327) < 1e-5);
  assert.equal(ref.significant, true);
});

test('Pearson correlation test matches reference math and worked example', () => {
  const x = parseStatNumberList(STAT_TEST_EXAMPLES.pearsonX);
  const y = parseStatNumberList(STAT_TEST_EXAMPLES.pearsonY);
  const worked = runPearsonCorrelationTest(x, y);
  assert.equal(worked.df, 8);
  assert.ok(Math.abs(worked.statistic - 0.943885) < 1e-5);
  assert.ok(Math.abs((worked.tStatistic ?? 0) - 8.083334) < 1e-4);
  assert.ok(Math.abs(worked.pValue - 0.00004053) < 1e-5);
  assert.equal(worked.formattedPValue, 'p < 0.0001');
  assert.equal(worked.significant, true);

  // Analytical non-significant negative correlation: r = -0.6, t = -1.5, df = 4, p = 0.208
  const ns = runPearsonCorrelationTest([1, 2, 3, 4, 5, 6], [10, 8, 11, 7, 9, 6]);
  assert.equal(ns.df, 4);
  assert.ok(Math.abs(ns.statistic - -0.6) < 1e-6);
  assert.ok(Math.abs((ns.tStatistic ?? 0) - -1.5) < 1e-6);
  assert.ok(Math.abs(ns.pValue - 0.208) < 1e-5);
  assert.equal(ns.significant, false);

  const summary = formatStatTestAsText(ns);
  assert.ok(summary.includes('p = 0.2080'));
  assert.ok(summary.includes('Correlation (r):'));
});

test('Statistical test engine rejects invalid inputs with FriendlyFileError instead of crashing', () => {
  // Too few values
  assert.throws(() => runOneSampleTTest([5], 3), FriendlyFileError);
  assert.throws(() => runWelchTwoSampleTTest([5], [1, 2]), FriendlyFileError);
  assert.throws(() => runWelchTwoSampleTTest([1, 2], [5]), FriendlyFileError);
  assert.throws(() => runPairedTTest([5], [6]), FriendlyFileError);
  assert.throws(() => runPearsonCorrelationTest([1, 2], [3, 4]), FriendlyFileError);

  // Unequal paired / correlation lengths
  assert.throws(() => runPairedTTest([1, 2, 3], [4, 5]), FriendlyFileError);
  assert.throws(() => runPearsonCorrelationTest([1, 2, 3, 4], [5, 6, 7]), FriendlyFileError);

  // Zero variance
  assert.throws(() => runOneSampleTTest([5, 5, 5, 5], 3), FriendlyFileError);
  assert.throws(() => runWelchTwoSampleTTest([4, 4, 4], [6, 6, 6]), FriendlyFileError);
  assert.throws(() => runPairedTTest([10, 12, 14], [12, 14, 16]), FriendlyFileError);
  assert.throws(() => runPearsonCorrelationTest([1, 2, 3], [5, 5, 5]), FriendlyFileError);

  // Negative, non-numeric, uneven, or < 2x2 Chi-square grids
  assert.throws(() => parseChiSquareGrid('10, -2\n5, 8'), FriendlyFileError);
  assert.throws(() => parseChiSquareGrid('10, abc\n5, 8'), FriendlyFileError);
  assert.throws(() => parseChiSquareGrid('10, 20'), FriendlyFileError);
  assert.throws(() => parseChiSquareGrid('10\n20'), FriendlyFileError);
  assert.throws(() => parseChiSquareGrid('10, 20, 30\n5, 8'), FriendlyFileError);
  assert.throws(() => runChiSquareIndependenceTest([[0, 0], [5, 8]]), FriendlyFileError);
});
