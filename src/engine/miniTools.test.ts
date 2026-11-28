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

test('Public SEO route parser and per-page metadata match all 7 new URLs exactly', () => {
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
  assert.equal(resetRoute.kind, 'reset-password');
  const resetMeta = getSeoMetaForRoute(resetRoute);
  assert.equal(resetMeta.title, 'Reset password — AutoAnalyst');
  assert.ok(resetMeta.robots?.includes('noindex'));

  const missing = parsePublicRoute('/this-page-does-not-exist');
  assert.equal(missing.kind, 'not-found');
  const missingMeta = getSeoMetaForRoute(missing);
  assert.equal(missingMeta.title, 'Page not found — AutoAnalyst');
  assert.ok(missingMeta.robots?.includes('noindex'));

  assert.equal(parsePublicRoute('/tools/unknown-tool').kind, 'not-found');
  assert.equal(parsePublicRoute('/guides/does-not-exist').kind, 'not-found');
});
