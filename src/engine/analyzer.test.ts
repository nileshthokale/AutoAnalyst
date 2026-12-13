import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCsvText,
  parseJsonText,
  parsePastedTableText,
  parseXmlText,
  FriendlyFileError,
} from './parsers';
import { buildBankingSample, buildEcommerceSample, buildFoodDeliverySample } from './samples';
import { analyzeUploadedFile, runAutoAnalysis } from './analyzer';
import {
  computeNiceTicks,
  formatAxisCompact,
  formatIndianCompact,
  formatIndianCurrency,
  formatIndianNumber,
} from './formatters';
import { buildCleanedCsv, buildCleanedExcelBuffer, buildPrintableHtmlReport } from './exporter';
import { buildChartTakeaway, DEFAULT_SECTION_VISIBILITY } from './dashboardPrefs';
import { slugifyChartTitle } from './chartPngExporter';
import { detectLocalMode } from './mode';
import {
  formatMobileSamplingNotice,
  isMemoryError,
  MEMORY_SAFETY_ERROR_MESSAGE,
} from './uploadLimits';

test('Indian number and currency formatting works accurately', () => {
  assert.equal(formatIndianNumber(124500), '1,24,500');
  assert.equal(formatIndianCurrency(124500, false), '₹1,24,500');
  assert.equal(formatIndianCompact(1450000, true), '₹14.5 L');
  assert.equal(formatIndianCompact(25000000, true), '₹2.5 Cr');
});

test('Parsers handle CSV, JSON, XML and throw friendly errors on empty/broken files', () => {
  const csv = `order_id,city,price\nORD-1,Mumbai,"₹1,200"\nORD-2,Delhi,"₹2,500"`;
  const parsedCsv = parseCsvText(csv, 'test.csv');
  assert.equal(parsedCsv.rows.length, 2);
  assert.equal(parsedCsv.columns.length, 3);

  const json = JSON.stringify({
    records: [
      { id: 1, name: 'A', amount: 500 },
      { id: 2, name: 'B', amount: 800 },
    ],
  });
  const parsedJson = parseJsonText(json, 'test.json');
  assert.equal(parsedJson.rows.length, 2);

  const xml = `<orders><order><id>1</id><city>Pune</city><val>100</val></order><order><id>2</id><city>Mumbai</city><val>250</val></order></orders>`;
  const parsedXml = parseXmlText(xml, 'test.xml');
  assert.equal(parsedXml.rows.length, 2);
  assert.deepEqual(parsedXml.columns, ['id', 'city', 'val']);

  assert.throws(() => parseCsvText('   ', 'empty.csv'), FriendlyFileError);
  assert.throws(() => parseJsonText('{broken json', 'bad.json'), FriendlyFileError);
  assert.throws(() => parseXmlText('<broken', 'bad.xml'), FriendlyFileError);
});

test('E-Commerce sample auto-detects industry, cleans duplicates/rupees/dates, and protects PIN codes & ratings', () => {
  const ds = buildEcommerceSample();
  assert.ok(ds.rows.length >= 250);

  const report = runAutoAnalysis(ds);
  assert.equal(report.industry, 'E-Commerce');
  assert.equal(report.health.duplicateRowsRemoved, 4);
  assert.equal(report.rowCountClean, ds.rows.length - 4);
  assert.ok(report.health.score >= 50 && report.health.score <= 100);

  const byName = new Map(report.columns.map((c) => [c.name, c]));
  assert.equal(byName.get('order_id')?.type, 'ID');
  assert.equal(byName.get('price_inr')?.type, 'Continuous');
  assert.equal(byName.get('price_inr')?.isCurrency, true);
  assert.equal(byName.get('rating')?.type, 'Ordinal');
  assert.equal(byName.get('returned')?.type, 'Boolean');
  assert.equal(byName.get('order_date')?.type, 'Date/Time');
  // PIN code must NOT be Continuous
  assert.notEqual(byName.get('pin_code')?.type, 'Continuous');
  assert.equal(byName.get('pin_code')?.isYearOrCode, true);

  assert.ok(report.periodComparison !== null);
  assert.ok(report.managerQuestions.length >= 3);
  assert.ok(report.insights.length >= 3);
  assert.ok(report.charts.some((c) => c.kind === 'ordered_bar'));
  assert.ok(report.charts.some((c) => c.kind === 'line_trend'));
  assert.ok(report.charts.some((c) => c.kind === 'ranked_bar'));
  assert.ok(report.charts.some((c) => c.kind === 'histogram'));
});

test('Food Delivery sample uses dietary_type, balanced May/Jun months, realistic ratings, and negative delivery-time insight', () => {
  const ds = buildFoodDeliverySample();
  const report = runAutoAnalysis(ds);

  assert.equal(report.industry, 'Food Delivery');
  assert.equal(
    report.columns.some((c) => c.name === 'subscription_tier'),
    false,
    'SaaS subscription_tier column must not exist in Food Delivery sample'
  );
  const dietaryCol = report.columns.find((c) => c.name === 'dietary_type');
  assert.ok(dietaryCol, 'Expected dietary_type column');
  assert.equal(dietaryCol.type, 'Nominal');

  // Verify Ordered Bar for 1-5★ rating preserves natural 1 ★ .. 5 ★ order
  const ratingChart = report.charts.find((c) => c.id.includes('rating') && c.kind === 'ordered_bar');
  assert.ok(ratingChart, 'Expected Ordered Scale chart for rating');
  assert.deepEqual(
    ratingChart.data.map((d) => d.label),
    ['1 ★', '2 ★', '3 ★', '4 ★', '5 ★']
  );

  // Verify realistic right-skewed rating distribution (4★ & 5★ clearly dominate over 1★ & 2★)
  const countByStar = new Map(ratingChart.data.map((d) => [d.label, d.value]));
  const highStars = (countByStar.get('4 ★') ?? 0) + (countByStar.get('5 ★') ?? 0);
  const lowStars = (countByStar.get('1 ★') ?? 0) + (countByStar.get('2 ★') ?? 0);
  assert.ok(
    (countByStar.get('5 ★') ?? 0) >= 45,
    `Expected realistic 5★ count (>= 45), got ${countByStar.get('5 ★')}`
  );
  assert.ok(
    highStars > lowStars * 2,
    `Expected 4★+5★ (${highStars}) to significantly outweigh 1★+2★ (${lowStars})`
  );

  // Verify June vs May comparison is balanced (no misleading -63% partial-month cliff)
  assert.ok(report.periodComparison !== null);
  assert.ok(
    Math.abs(report.periodComparison.changePct) < 35,
    `Expected realistic month-over-month change (<35%), got ${report.periodComparison.changePct.toFixed(1)}%`
  );

  // Verify relationship insight exists and never uses forbidden jargon
  const relInsight = report.insights.find((i) => i.kind === 'relationship');
  assert.ok(relInsight, 'Expected strong relationship insight between delivery_minutes and rating');
  const allReportText = JSON.stringify({
    q: report.managerQuestions,
    ins: report.insights,
  }).toLowerCase();
  assert.ok(!allReportText.includes('correlation coefficient'));
  assert.ok(!allReportText.includes('p-value'));
});

test('Banking sample detects Banking industry, ordered Credit Tier, and Indian lakh/crore balances', () => {
  const ds = buildBankingSample();
  const report = runAutoAnalysis(ds);

  assert.equal(report.industry, 'Banking');
  const creditCol = report.columns.find((c) => c.name === 'credit_tier');
  assert.equal(creditCol?.type, 'Ordinal');
  assert.deepEqual(creditCol?.ordinalOrder, ['Low', 'Medium', 'High']);
  assert.ok(report.managerQuestions.some((q) => q.question.toLowerCase().includes('balance')));

  const html = buildPrintableHtmlReport(report);
  assert.ok(html.includes('AutoAnalyst Full Analyst Report'));
  const csv = buildCleanedCsv(report);
  assert.ok(csv.split('\n').length === report.rowCountClean + 1);
});

test('Low-confidence mystery column is skipped by default and can be restored via type override', () => {
  const csv = [
    'id,city,amount,col_7,phone_no,year',
    '1,Mumbai,₹1200,abc,9876543210,2024',
    '2,Delhi,₹2400,452,9876543211,2024',
    '3,Mumbai,₹1800,??!,9876543212,2025',
    '4,Pune,₹3100,998,9876543213,2025',
    '5,Mumbai,₹1950,xyz,9876543214,2026',
    '6,Delhi,₹2100,120,9876543215,2026',
  ].join('\n');

  const ds = parseCsvText(csv, 'custom.csv');
  const report = runAutoAnalysis(ds);

  const mystery = report.columns.find((c) => c.name === 'col_7');
  assert.equal(mystery?.skipped, true);
  assert.ok(report.skippedColumns.some((s) => s.reason.includes('Skipped col_7')));

  const phone = report.columns.find((c) => c.name === 'phone_no');
  const yr = report.columns.find((c) => c.name === 'year');
  assert.notEqual(phone?.type, 'Continuous');
  assert.notEqual(yr?.type, 'Continuous');

  // Override col_7 to Nominal -> should no longer be skipped and confidence = 100
  const regenerated = runAutoAnalysis(ds, { col_7: 'Nominal' });
  const updatedCol = regenerated.columns.find((c) => c.name === 'col_7');
  assert.equal(updatedCol?.skipped, false);
  assert.equal(updatedCol?.type, 'Nominal');
  assert.equal(updatedCol?.confidence, 100);
});

test('Nice round ticks and compact non-overlapping histogram bins work across all 3 sample datasets', () => {
  const nice = computeNiceTicks(301_000, 1_140_000, 3, true);
  assert.equal(nice.min, 0);
  assert.ok(nice.step % 100_000 === 0, `Expected round Lakh step, got ${nice.step}`);
  assert.equal(formatAxisCompact(nice.ticks[1], true), '₹5L');

  for (const builder of [buildEcommerceSample, buildFoodDeliverySample, buildBankingSample]) {
    const report = runAutoAnalysis(builder());
    const hist = report.charts.find((c) => c.kind === 'histogram');
    assert.ok(hist, `Expected histogram in ${report.fileName}`);
    assert.ok(hist.data.length >= 4 && hist.data.length <= 6, `Expected 4-6 bins, got ${hist.data.length}`);
    for (const bin of hist.data) {
      assert.ok(bin.shortLabel, `Expected shortLabel on bin ${bin.label}`);
      assert.ok(!bin.shortLabel.includes('…'), `shortLabel should not truncate: ${bin.shortLabel}`);
      assert.ok(bin.shortLabel.length <= 12, `shortLabel too wide (${bin.shortLabel})`);
    }
  }
});

test('Partial latest month is flagged and compared using daily averages instead of raw monthly totals', () => {
  const rows = ['order_id,order_date,amount_inr'];
  // Full May 2026: 30 days, ₹1,000/day -> total ₹30,000
  for (let d = 1; d <= 30; d++) {
    rows.push(`M-${d},2026-05-${String(d).padStart(2, '0')},₹1000`);
  }
  // Partial June 2026: only first 10 days, ₹1,200/day -> raw total ₹12,000 (-60% raw, but +20% daily avg!)
  for (let d = 1; d <= 10; d++) {
    rows.push(`J-${d},2026-06-${String(d).padStart(2, '0')},₹1200`);
  }

  const ds = parseCsvText(rows.join('\n'), 'partial_june.csv');
  const report = runAutoAnalysis(ds);

  assert.ok(report.periodComparison !== null);
  assert.equal(report.periodComparison.isPartialPeriod, true);
  assert.equal(report.periodComparison.unitSuffix, '/day');
  assert.equal(report.periodComparison.direction, 'up');
  assert.ok(
    report.periodComparison.changePct > 15,
    `Expected daily average to be up ~24%, got ${report.periodComparison.changePct.toFixed(1)}%`
  );
  assert.ok(report.periodComparison.summarySentence.toLowerCase().includes('partial month'));
  assert.ok(report.periodComparison.summarySentence.includes('/day'));
});

test('Fix 1, 5, 6: Messy Indian text money parses as Continuous, totals row is dropped, and UPI/Card is Nominal', () => {
  const csv = [
    'order_id,order_date,city,payment_mode,quantity,Amount',
    'ORD-01,2026-05-02,Mumbai,UPI,2,"₹1,165/-"',
    'ORD-02,2026-05-05,Delhi,Card,1,"Rs. 2053"',
    'ORD-03,2026-05-08,Mumbai,UPI,3,"293"',
    'ORD-04,2026-05-12,Pune,Card,2,"INR 1,500"',
    'ORD-05,2026-05-15,Mumbai,UPI,1,"₹3,420/-"',
    'ORD-06,2026-05-18,Delhi,Card,4,"Rs 890/-"',
    'ORD-07,2026-05-21,Pune,UPI,2,"₹2,100"',
    'ORD-08,2026-05-24,Mumbai,Card,1,"Rs. 1,750/-"',
    'ORD-09,2026-05-26,Delhi,UPI,3,"640"',
    'ORD-10,2026-05-28,Mumbai,Card,2,"₹4,250/-"',
    'Grand Total,,,,21,"₹18,061/-"',
  ].join('\n');

  const ds = parseCsvText(csv, 'messy_sales.csv');
  const report = runAutoAnalysis(ds);

  // Fix 5: Grand Total summary row removed and logged
  assert.equal(report.rowCountRaw, 11);
  assert.equal(report.rowCountClean, 10);
  assert.ok(
    report.cleaningLog.some((a) => a.category === 'summary_rows' && a.count === 1),
    'Expected summary_rows cleaning log entry for Grand Total row'
  );

  // Fix 1: Amount parsed cleanly as Continuous currency with real numbers everywhere
  const amountCol = report.columns.find((c) => c.name === 'Amount');
  assert.ok(amountCol, 'Expected Amount column');
  assert.equal(amountCol.skipped, false, 'Amount must NOT be skipped');
  assert.equal(amountCol.type, 'Continuous');
  assert.equal(amountCol.isCurrency, true);
  assert.ok(amountCol.confidence >= 90, `Expected high confidence, got ${amountCol.confidence}`);

  const parsedAmounts = report.cleanedRows.map((r) => r['Amount']);
  assert.equal(parsedAmounts[0], 1165);
  assert.equal(parsedAmounts[1], 2053);
  assert.equal(parsedAmounts[2], 293);
  assert.equal(parsedAmounts[3], 1500);
  assert.ok(parsedAmounts.every((v) => typeof v === 'number'));

  // Cleaning log accurately reflects real standardisations
  const moneyAction = report.cleaningLog.find(
    (a) => a.category === 'numbers' && a.detail.includes('Amount')
  );
  assert.ok(moneyAction, 'Expected number standardisation entry for Amount');
  assert.ok(moneyAction.detail.includes('/-'));

  // Fix 6: Payment_Mode with UPI/Card must classify as Nominal, NOT Boolean
  const payCol = report.columns.find((c) => c.name === 'payment_mode');
  assert.equal(payCol?.type, 'Nominal');
});

test('Fix 2: Never answer a revenue question or money period comparison with a non-money column like quantity', () => {
  const rows = ['order_id,order_date,product,category,city,quantity'];
  for (let i = 1; i <= 15; i++) {
    rows.push(`M-${i},2026-05-${String(i).padStart(2, '0')},Shoes,Footwear,Mumbai,${(i % 4) + 1}`);
  }
  for (let i = 1; i <= 15; i++) {
    rows.push(`J-${i},2026-06-${String(i).padStart(2, '0')},Jacket,Apparel,Delhi,${(i % 3) + 2}`);
  }

  const ds = parseCsvText(rows.join('\n'), 'orders_no_money.csv');
  const report = runAutoAnalysis(ds);

  assert.equal(report.industry, 'E-Commerce');
  // Must NOT compare quantity as sales/revenue
  assert.equal(report.periodComparison, null);
  assert.ok(
    report.periodComparisonNote && report.periodComparisonNote.toLowerCase().includes('revenue'),
    'Expected plain note stating revenue is not available'
  );

  // City revenue question must explicitly state revenue is not available instead of substituting quantity
  const cityQ = report.managerQuestions.find((q) => q.question.toLowerCase().includes('revenue'));
  assert.ok(cityQ, 'Expected revenue manager question explaining unavailability');
  assert.ok(cityQ.answer.toLowerCase().includes('revenue is not available'));
  assert.ok(!cityQ.answer.includes('₹'));
});

test('Fix 3: Known ranked scales (school grades, performance bands, quality, tiers) classify as Ordinal in exact order', () => {
  const csv = [
    'student_id,grade,performance,quality,tier,score',
    'S1,A+,Excellent,Excellent,Gold,98',
    'S2,A,High,Very Good,Gold,90',
    'S3,B,Medium,Good,Silver,78',
    'S4,C,Medium,Fair,Silver,65',
    'S5,D,Low,Poor,Bronze,52',
    'S6,F,Low,Poor,Bronze,35',
    'S7,A,High,Very Good,Gold,88',
    'S8,B,High,Good,Silver,81',
    'S9,C,Medium,Fair,Bronze,68',
    'S10,A+,Excellent,Excellent,Gold,96',
  ].join('\n');

  const ds = parseCsvText(csv, 'school_grades.csv');
  const report = runAutoAnalysis(ds);
  const byName = new Map(report.columns.map((c) => [c.name, c]));

  assert.equal(byName.get('grade')?.type, 'Ordinal');
  assert.deepEqual(byName.get('grade')?.ordinalOrder, ['F', 'D', 'C', 'B', 'A', 'A+']);

  assert.equal(byName.get('performance')?.type, 'Ordinal');
  assert.deepEqual(byName.get('performance')?.ordinalOrder, ['Low', 'Medium', 'High', 'Excellent']);

  assert.equal(byName.get('quality')?.type, 'Ordinal');
  assert.deepEqual(byName.get('quality')?.ordinalOrder, ['Poor', 'Fair', 'Good', 'Very Good', 'Excellent']);

  assert.equal(byName.get('tier')?.type, 'Ordinal');
  assert.deepEqual(byName.get('tier')?.ordinalOrder, ['Bronze', 'Silver', 'Gold']);
});

test('Fix 4: Sparse HR dataset omits meaningless 1-vs-1 period comparison and shows a plain note', () => {
  const csv = [
    'employee_id,department,joining_date,salary_inr,performance_band',
    'EMP-01,Engineering,2024-02-10,₹120000,High',
    'EMP-02,Sales,2024-06-14,₹85000,Medium',
    'EMP-03,Product,2024-11-03,₹115000,Excellent',
    'EMP-04,Engineering,2025-03-19,₹130000,High',
    'EMP-05,Operations,2025-07-22,₹72000,Medium',
    'EMP-06,Engineering,2025-11-12,₹140000,Excellent',
    'EMP-07,Sales,2025-12-08,₹100660,Low',
  ].join('\n');

  const ds = parseCsvText(csv, 'hr_employees.csv');
  const report = runAutoAnalysis(ds);

  assert.equal(report.industry, 'HR & People');
  assert.equal(report.periodComparison, null);
  assert.ok(
    report.periodComparisonNote && report.periodComparisonNote.toLowerCase().includes('not enough'),
    `Expected sparse-period note, got: ${report.periodComparisonNote}`
  );
  assert.equal(
    report.managerQuestions.some((q) => q.id === 'mq-period'),
    false,
    'Should not include misleading period comparison question'
  );
});

test('Fix 7: Weather time-series uses non-sales wording and averages temperatures instead of summing', () => {
  const rows = ['reading_date,city,temperature_c,humidity_pct,rainfall_mm'];
  // 15 days in May (~28°C avg)
  for (let d = 1; d <= 15; d++) {
    const city = d % 2 === 0 ? 'Mumbai' : 'Pune';
    const temp = 27 + (d % 3); // 27, 28, 29 -> avg 28
    rows.push(`2026-05-${String(d).padStart(2, '0')},${city},${temp},${60 + (d % 5)},${d % 4}`);
  }
  // 15 days in June (~32°C avg)
  for (let d = 1; d <= 15; d++) {
    const city = d % 2 === 0 ? 'Mumbai' : 'Pune';
    const temp = 31 + (d % 3); // 31, 32, 33 -> avg 32
    rows.push(`2026-06-${String(d).padStart(2, '0')},${city},${temp},${72 + (d % 5)},${4 + (d % 5)}`);
  }

  const ds = parseCsvText(rows.join('\n'), 'weather_daily.csv');
  const report = runAutoAnalysis(ds);

  assert.equal(report.industry, 'Weather');

  // Must NOT use sales/revenue phrasing in Manager Questions
  for (const mq of report.managerQuestions) {
    const text = `${mq.question} ${mq.answer}`.toLowerCase();
    assert.ok(!text.includes('sales'), `Weather report must not mention sales: ${mq.question}`);
    assert.ok(!text.includes('revenue'), `Weather report must not mention revenue: ${mq.question}`);
  }

  // Period comparison must average temperature (~28 vs ~32, NOT summed ~420 vs ~480)
  assert.ok(report.periodComparison !== null);
  assert.equal(report.periodComparison.aggregation, 'avg');
  assert.ok(
    report.periodComparison.previousValue >= 27 && report.periodComparison.previousValue <= 29,
    `Expected May avg ~28, got ${report.periodComparison.previousValue}`
  );
  assert.ok(
    report.periodComparison.latestValue >= 31 && report.periodComparison.latestValue <= 33,
    `Expected June avg ~32, got ${report.periodComparison.latestValue}`
  );

  // Trend chart must also plot monthly averages, not sums
  const trendChart = report.charts.find((c) => c.kind === 'line_trend');
  assert.ok(trendChart, 'Expected line_trend chart for weather');
  for (const pt of trendChart.data) {
    assert.ok(pt.value < 50, `Expected average temperature (<50), got summed value ${pt.value}`);
  }
});

test('Auto mode detection routes localhost and private LAN IPs to Local mode, public hosts strictly to Live mode, and ignores ?mode=local on non-local hosts', () => {
  assert.equal(detectLocalMode('localhost', ''), true);
  assert.equal(detectLocalMode('127.0.0.1', ''), true);
  assert.equal(detectLocalMode('::1', ''), true);
  assert.equal(detectLocalMode('[::1]', ''), true);

  // Private home-network IPv4 ranges also open directly in Local mode
  assert.equal(detectLocalMode('192.168.1.42', ''), true);
  assert.equal(detectLocalMode('192.168.0.1', ''), true);
  assert.equal(detectLocalMode('10.0.0.5', ''), true);
  assert.equal(detectLocalMode('10.255.255.254', ''), true);
  assert.equal(detectLocalMode('172.16.0.1', ''), true);
  assert.equal(detectLocalMode('172.24.10.20', ''), true);
  assert.equal(detectLocalMode('172.31.255.254', ''), true);

  // Non-private / out-of-range / malformed IPs stay Live mode
  assert.equal(detectLocalMode('172.15.0.1', ''), false);
  assert.equal(detectLocalMode('172.32.0.1', ''), false);
  assert.equal(detectLocalMode('192.169.1.1', ''), false);
  assert.equal(detectLocalMode('8.8.8.8', ''), false);
  assert.equal(detectLocalMode('192.168.1.999', ''), false);
  assert.equal(detectLocalMode('10.0.0.1.example.com', ''), false);

  // Public / non-local domains are ALWAYS Live mode, even if ?mode=local is appended
  assert.equal(detectLocalMode('autooanalyst.vercel.app', ''), false);
  assert.equal(detectLocalMode('autooanalyst.vercel.app', '?mode=local'), false);
  assert.equal(detectLocalMode('ais-dev-5yctpprorg5djs2gi5d357.asia-east1.run.app', ''), false);
  assert.equal(detectLocalMode('ais-dev-5yctpprorg5djs2gi5d357.asia-east1.run.app', '?mode=local'), false);
  assert.equal(detectLocalMode('autoanalyst.example.com', ''), false);
  assert.equal(detectLocalMode('autoanalyst.example.com', '?mode=local'), false);

  // ?mode=live remains available on local addresses only for developer testing
  assert.equal(detectLocalMode('localhost', '?mode=live'), false);
  assert.equal(detectLocalMode('127.0.0.1', '?mode=live'), false);
  assert.equal(detectLocalMode('192.168.1.42', '?mode=live'), false);
  assert.equal(detectLocalMode('localhost', '?mode=local'), true);
});

test('Dashboard exposes primaryMetric, anomalyAlerts, topCorrelations, and Power BI .xlsx export', () => {
  const report = runAutoAnalysis(buildBankingSample());
  assert.ok(report.primaryMetric !== null);
  assert.ok(report.primaryMetric.formattedValue.includes('₹'));
  assert.ok(report.anomalyAlerts.length >= 1, 'Expected at least 1 anomaly alert in Banking sample');
  assert.ok(report.topCorrelations.length >= 1, 'Expected at least 1 strong correlation in Banking sample');

  const xlsxBuf = buildCleanedExcelBuffer(report);
  const bytes = new Uint8Array(xlsxBuf);
  assert.ok(bytes.length > 1000, 'Expected non-empty .xlsx buffer');
  // XLSX is a ZIP archive starting with "PK" (0x50, 0x4B)
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
});

test('Pharmacy Fix 1: Prefers NET money column over paid_amount/total_amount and exposes totals for every money column', () => {
  const rows = ['bill_no,bill_date,supplier_city,paid_amount,total_amount,net_amount'];
  for (let i = 1; i <= 20; i++) {
    const day = String((i % 20) + 1).padStart(2, '0');
    rows.push(`PB-${i},2026-05-${day},Pune,9000,10000,11500`);
  }
  for (let i = 21; i <= 40; i++) {
    const day = String((i % 20) + 1).padStart(2, '0');
    rows.push(`PB-${i},2026-06-${day},Mumbai,9500,10500,12000`);
  }

  const ds = parseCsvText(rows.join('\n'), 'pharmacy_purchases.csv');
  const report = runAutoAnalysis(ds);

  // NET column MUST be chosen as primaryMetric & periodComparison measure
  assert.ok(report.primaryMetric !== null);
  assert.equal(report.primaryMetric.label, 'Total Net Amount');
  assert.equal(report.primaryMetric.formattedValue, '₹4.7 L'); // 20*11500 + 20*12000 = 470,000
  assert.ok(report.periodComparison !== null);
  assert.equal(report.periodComparison.metricLabel, 'Net Amount');

  // Money Summary MUST list ALL 3 currency columns with Net Amount marked primary
  assert.equal(report.moneySummary.length, 3);
  assert.equal(report.moneySummary[0].columnName, 'net_amount');
  assert.equal(report.moneySummary[0].isPrimary, true);
  assert.equal(report.moneySummary[0].total, 470_000);
  const byCol = new Map(report.moneySummary.map((m) => [m.columnName, m]));
  assert.equal(byCol.get('paid_amount')?.total, 370_000);
  assert.equal(byCol.get('total_amount')?.total, 410_000);
});

test('Pharmacy Fix 2: Partial-month daily average divides by active days and suppresses zero/unreliable comparisons', () => {
  // Case A: Partial June with 103 orders spread across 5 active days (Jun 1–5), ₹2,000 each -> ₹2,06,000 / 5 = ₹41,200/day
  const rowsA = ['bill_id,bill_date,net_amount'];
  for (let d = 1; d <= 25; d++) {
    for (let k = 0; k < 10; k++) {
      rowsA.push(`M-${d}-${k},2026-05-${String(d).padStart(2, '0')},1500`);
    }
  }
  for (let i = 0; i < 103; i++) {
    const day = (i % 5) + 1;
    rowsA.push(`J-${i},2026-06-${String(day).padStart(2, '0')},2000`);
  }
  const repA = runAutoAnalysis(parseCsvText(rowsA.join('\n'), 'partial_103.csv'));
  assert.ok(repA.periodComparison !== null);
  assert.equal(repA.periodComparison.isPartialPeriod, true);
  assert.equal(repA.periodComparison.latestDaysCovered, 5);
  assert.ok(repA.periodComparison.latestValue > 40_000);
  assert.ok(!repA.periodComparison.summarySentence.includes('₹0/day'));

  // Case B: Partial latest month has 103 records, all with ₹0 net_amount (e.g. unbilled/zero entries) -> MUST suppress instead of printing ₹0/day, down 100%
  const rowsB = ['bill_id,bill_date,net_amount'];
  for (let d = 1; d <= 25; d++) {
    rowsB.push(`M-${d},2026-05-${String(d).padStart(2, '0')},10000`);
  }
  for (let i = 0; i < 103; i++) {
    const day = (i % 5) + 1;
    rowsB.push(`J-${i},2026-06-${String(day).padStart(2, '0')},0`);
  }
  const repB = runAutoAnalysis(parseCsvText(rowsB.join('\n'), 'partial_zero_guard.csv'));
  assert.equal(repB.periodComparison, null, 'Must suppress comparison instead of printing ₹0/day');
  assert.ok(repB.periodComparisonNote && repB.periodComparisonNote.toLowerCase().includes('omitted'));
});

test('Pharmacy Fix 3: Category share percentages always divide by FULL total (never excluding blank category rows)', () => {
  const rows = ['bill_id,supplier_city,net_amount'];
  // 30 rows Pune = ₹3,00,000 (30% of ₹10,00,000)
  for (let i = 1; i <= 30; i++) rows.push(`P-${i},Pune,10000`);
  // 20 rows Mumbai = ₹2,00,000 (20% of ₹10,00,000)
  for (let i = 1; i <= 20; i++) rows.push(`M-${i},Mumbai,10000`);
  // 50 rows blank supplier_city = ₹5,00,000 (50% of ₹10,00,000)
  for (let i = 1; i <= 50; i++) rows.push(`B-${i},,10000`);

  const ds = parseCsvText(rows.join('\n'), 'purchases_blanks.csv');
  const report = runAutoAnalysis(ds);

  // Manager Question must report Pune as 30% of total (NOT inflated 60% of non-blank!)
  const cityQ = report.managerQuestions.find(
    (q) => q.question.toLowerCase().includes('supplier city') || q.question.toLowerCase().includes('city')
  );
  assert.ok(cityQ, 'Expected supplier city manager question');
  assert.ok(cityQ.answer.includes('30%'), `Expected 30% of full total, got: ${cityQ.answer}`);
  assert.ok(!cityQ.answer.includes('60%'), `Must NOT inflate share to 60% by dropping blanks: ${cityQ.answer}`);

  // Dominance insight must NOT falsely claim Pune is >40% (60%) when Pune is only 30% of all 100 records
  const falseDom = report.insights.find(
    (i) => i.kind === 'dominance' && i.headline.includes('Pune')
  );
  assert.equal(falseDom, undefined, 'Pune (30% of all rows) must not trigger >40% dominance insight');

  // Ranked bar chart must include Not specified slice and Pune at 30% share
  const rankedChart = report.charts.find((c) => c.kind === 'ranked_bar');
  assert.ok(rankedChart, 'Expected ranked bar chart');
  const puneBar = rankedChart.data.find((d) => d.label === 'Pune');
  const blankBar = rankedChart.data.find((d) => d.label === 'Not specified');
  assert.ok(puneBar && puneBar.meta?.includes('30%'), `Expected Pune bar meta 30%, got ${puneBar?.meta}`);
  assert.ok(blankBar && blankBar.meta?.includes('50%'), `Expected Not specified bar at 50%, got ${blankBar?.meta}`);
});

test('Pharmacy Fix 4: Purchase Rate uses ₹ (never %) in alerts, and expiry_date never triggers spike days or time trends', () => {
  const rows = ['batch_id,item_name,expiry_date,purchase_rate,mrp,stock_qty'];
  for (let i = 1; i <= 30; i++) {
    const month = String(((i - 1) % 6) + 1).padStart(2, '0');
    const day = String(((i - 1) % 20) + 1).padStart(2, '0');
    // Normal purchase_rate 50–120, plus 2 extreme high values (4500, 8375)
    const rate = i === 29 ? 4500 : i === 30 ? 8375 : 50 + (i % 7) * 10;
    const mrp = rate * 1.25;
    rows.push(`B-${i},Med-${i % 4},2028-${month}-${day},${rate},${mrp},${10 + i}`);
  }

  const ds = parseCsvText(rows.join('\n'), 'stock_batches.csv');
  const report = runAutoAnalysis(ds);

  const rateCol = report.columns.find((c) => c.name === 'purchase_rate');
  assert.ok(rateCol);
  assert.equal(rateCol.isCurrency, true, 'purchase_rate must be currency (₹)');
  assert.equal(rateCol.isPercentage, false, 'purchase_rate must NOT be percentage (%)');

  const rateAlert = report.anomalyAlerts.find((a) => a.columnName === 'purchase_rate');
  assert.ok(rateAlert, 'Expected anomaly alert for purchase_rate');
  assert.ok(rateAlert.highestValue.includes('₹'), `Expected ₹ in highestValue, got ${rateAlert.highestValue}`);
  assert.ok(!rateAlert.highestValue.includes('%'), `Must NOT show % on Purchase Rate: ${rateAlert.highestValue}`);
  assert.ok(!rateAlert.summary.includes('%'), `Alert summary must not show %: ${rateAlert.summary}`);

  // expiry_date must still be classified Date/Time in Column Explorer,
  // but must NOT produce a spike-day insight, period comparison, or line_trend chart
  const expCol = report.columns.find((c) => c.name === 'expiry_date');
  assert.equal(expCol?.type, 'Date/Time');
  assert.equal(report.periodComparison, null, 'expiry_date must not produce period comparison');
  assert.equal(
    report.insights.some((i) => i.kind === 'anomaly_day'),
    false,
    'expiry_date must not trigger spike-day insight'
  );
  assert.equal(
    report.charts.some((c) => c.kind === 'line_trend'),
    false,
    'expiry_date must not produce a line_trend activity chart'
  );
});

test('Two-Layer Row Policy — DESKTOP 100,000 rows: exact 1,000,000 total, full-file charts & CSV export, zero sample wording', () => {
  const totalDataRows = 100_000;
  const channels = ['Web', 'App', 'Partner', 'Direct'];
  const regions = ['North', 'South', 'East', 'West', 'Central'];
  const payments = ['UPI', 'Card', 'NetBanking', 'Wallet'];
  const lines = new Array<string>(totalDataRows + 1);
  lines[0] = 'row_id,order_date,channel,region,payment_method,amount,score,units,latency_ms';
  for (let i = 0; i < totalDataRows; i++) {
    const month = String((i % 12) + 1).padStart(2, '0');
    const day = String((i % 28) + 1).padStart(2, '0');
    const channel = channels[i % channels.length];
    const region = regions[i % regions.length];
    const payment = payments[i % payments.length];
    // Skewed score with clear outliers every 250th row to trigger box plot
    const score = i % 250 === 0 ? 980 : 40 + (i % 35);
    const units = 1 + (i % 9);
    const latency = 120 + units * 18 + (i % 15);
    lines[i + 1] = `R-${i + 1},2025-${month}-${day},${channel},${region},${payment},10,${score},${units},${latency}`;
  }

  const ds = parseCsvText(lines.join('\n'), 'desktop_100k.csv');
  assert.equal(ds.rows.length, totalDataRows, 'Parser must return ALL 100,000 rows without capping');

  const t0 = performance.now();
  const report = runAutoAnalysis(ds, {}, { isMobile: false });
  const elapsedMs = performance.now() - t0;

  assert.equal(report.rowCountClean, totalDataRows);
  assert.equal(report.cleanedRows.length, totalDataRows);
  assert.equal(report.detailSampling, undefined, 'Desktop must NEVER sample detail');

  // Layer 1 exact headline total: 100,000 * 10 = 1,000,000
  assert.equal(report.layer1?.columns.amount?.sum, 1_000_000);
  assert.equal(report.layer1?.columns.amount?.mean, 10);
  assert.equal(report.layer1?.columns.amount?.min, 10);
  assert.equal(report.layer1?.columns.amount?.max, 10);
  assert.equal(report.primaryMetric?.exactValue, 1_000_000);

  // All key chart types computed from full 100,000 rows
  const boxPlot = report.charts.find((c) => c.kind === 'box_plot');
  const heatmap = report.charts.find((c) => c.kind === 'correlation_heatmap');
  const donut = report.charts.find((c) => c.kind === 'donut');
  assert.ok(boxPlot && boxPlot.boxPlot, 'Expected box_plot on 100k dataset');
  assert.equal(boxPlot.boxPlot.count, totalDataRows);
  assert.ok(heatmap && heatmap.heatmap, 'Expected correlation_heatmap on 100k dataset');
  assert.ok(heatmap.basis.includes('1,00,000'));
  assert.ok(donut && donut.donutTotal === totalDataRows, 'Expected donut computed from all 100,000 rows');

  // Cleaned CSV export has EXACTLY 100,000 data rows
  const csv = buildCleanedCsv(report);
  const csvLines = csv.split('\n');
  assert.equal(csvLines.length, totalDataRows + 1, 'Cleaned CSV must contain header + 100,000 data rows');

  // Zero limit or sample wording anywhere in HTML report or cleaning log
  const html = buildPrintableHtmlReport(report);
  assert.ok(!/sample of/i.test(html), 'Desktop HTML report must never contain "sample of"');
  assert.ok(
    !report.cleaningLog.some((a) => a.category === 'sampling'),
    'Desktop cleaningLog must never contain a sampling entry'
  );
  assert.ok(elapsedMs < 30_000, `100k desktop analysis took unexpectedly long: ${elapsedMs}ms`);

  // Built-in E-Commerce sample parity check (256 rows, Total Price ₹35.4 L, Health 77/100)
  const ecom = runAutoAnalysis(buildEcommerceSample());
  assert.equal(ecom.rowCountClean, 256);
  assert.equal(ecom.primaryMetric?.formattedValue, '₹35.4 L');
  assert.equal(ecom.health.score, 77);

  // "Why is my score X?" breakdown: 5 rows, penalties add up to the score (within rounding)
  const bd = ecom.health.breakdown;
  assert.equal(bd.length, 5, 'Breakdown must have one row per penalty');
  assert.deepEqual(
    bd.map((b) => b.key),
    ['missing', 'duplicates', 'broken', 'outliers', 'skipped']
  );
  assert.ok(bd.every((b) => b.penalty >= 0 && b.label.length > 0 && b.detail.length > 0));
  const totalDeduction = bd.reduce((s, b) => s + b.penalty, 0);
  assert.ok(
    Math.abs(100 - totalDeduction - ecom.health.score) <= 1,
    `Breakdown deductions (${totalDeduction}) must explain score 77, got ${100 - totalDeduction}`
  );
  // E-Commerce has 4 duplicate rows removed: the duplicates row must carry a real penalty
  const dupRow = bd.find((b) => b.key === 'duplicates')!;
  assert.ok(dupRow.penalty > 0, 'Duplicates row must penalise the 4 removed rows');
  assert.ok(/4 duplicate/.test(dupRow.detail), 'Duplicates detail must name the real count');
  assert.equal(ecom.health.floorApplied, false);
});

test('Top Products ranking — E-Commerce ranks real products by money, Food ranks restaurants, Banking has none', () => {
  const ecom = runAutoAnalysis(buildEcommerceSample());
  const tp = ecom.topProducts;
  assert.ok(tp, 'E-Commerce must have a Top Products ranking');
  assert.equal(tp.title, 'Top Products');
  assert.equal(tp.columnLabel, 'Product');
  assert.equal(tp.metricLabel, 'Price (₹)');
  assert.equal(tp.isCurrency, true);
  assert.equal(tp.total, 3538823);
  assert.equal(tp.items[0].name, 'Pavilion 15 Laptop');
  assert.ok(tp.items[0].value > 1900000 && tp.items[0].value < 2000000, 'Top product value must be ~₹19.4 L');
  assert.ok(Math.abs(tp.items[0].sharePct - 55) < 1, 'Top product share must be ~55%');
  assert.equal(tp.items[0].count, 29);
  assert.ok(tp.items.length >= 5 && tp.items.length <= 10, 'Ranking shows 5–10 items');
  assert.ok(tp.items.every((it, i, arr) => i === 0 || arr[i - 1].value >= it.value), 'Items must be highest-first');
  const shares = tp.items.reduce((s, it) => s + it.sharePct, 0);
  assert.ok(shares <= 100 && shares > 50, 'Shown shares must sum below 100%');

  const food = runAutoAnalysis(buildFoodDeliverySample());
  assert.ok(food.topProducts, 'Food Delivery must rank restaurants');
  assert.equal(food.topProducts.title, 'Top Restaurants');
  assert.equal(food.topProducts.metricLabel, 'Order Value (₹)');
  assert.equal(food.topProducts.total, 153286);

  const bank = runAutoAnalysis(buildBankingSample());
  assert.equal(bank.topProducts, null, 'Banking has no product-like column, so no ranking');
});

test('Top Products ranking — count fallback when the file has no money column', () => {
  const csv = `Date,Product,City\n2026-01-05,Pen,Mumbai\n2026-01-06,Pencil,Delhi\n2026-01-07,Pen,Mumbai\n2026-01-08,Eraser,Pune\n2026-01-09,Pen,Delhi\n2026-01-10,Pencil,Mumbai\n2026-01-11,Pen,Pune\n2026-01-12,Eraser,Mumbai\n2026-01-13,Pen,Delhi\n2026-01-14,Pencil,Pune\n2026-01-15,Pen,Mumbai\n2026-01-16,Pen,Delhi`;
  const r = runAutoAnalysis(parseCsvText(csv, 'counts.csv'));
  const tp = r.topProducts;
  assert.ok(tp, 'Count fallback must still rank products');
  assert.equal(tp.isCurrency, false);
  assert.equal(tp.items[0].name, 'Pen');
  assert.equal(tp.items[0].value, 7);
  assert.equal(tp.total, 12);
  assert.ok(Math.abs(tp.items[0].sharePct - 58.3) < 0.5, 'Pen share must be 7/12');
});

test('Health breakdown — clean file scores 100 with zero deductions, wrecked file hits the 18 floor', () => {
  const clean = runAutoAnalysis(
    parseCsvText('Date,Product,Amount\n2026-01-05,Pen,100\n2026-01-06,Pencil,120\n2026-01-07,Pen,110\n2026-01-08,Eraser,90\n2026-01-09,Pencil,130\n2026-01-10,Pen,105\n2026-01-11,Eraser,95\n2026-01-12,Pencil,125\n2026-01-13,Pen,115\n2026-01-14,Eraser,85', 'clean.csv')
  );
  assert.equal(clean.health.score, 100);
  assert.ok(clean.health.breakdown.every((b) => b.penalty === 0));
  assert.equal(clean.health.floorApplied, false);

  // Every penalty maxed at once: blanks + duplicates + text money + extremes
  // + 3 blank columns — raw score goes below 18, so the floor must apply
  const wreckedLines = ['Date,Product,Amount,Price,Junk1,Junk2,Junk3'];
  for (let i = 0; i < 100; i++) wreckedLines.push('2026-01-05,Pen,"₹1,200","₹500",,,');
  for (let i = 0; i < 90; i++)
    wreckedLines.push(`2026-01-${String((i % 28) + 1).padStart(2, '0')},Pen,"₹${1000 + i * 10}","₹500",,,`);
  for (let i = 0; i < 10; i++)
    wreckedLines.push(`2026-01-${String((i % 28) + 1).padStart(2, '0')},Pen,"₹9,99,999","₹500",,,`);
  const wrecked = runAutoAnalysis(parseCsvText(wreckedLines.join('\n'), 'wrecked.csv'));
  assert.equal(wrecked.health.score, 18);
  assert.equal(wrecked.health.floorApplied, true);
  assert.ok(wrecked.health.breakdown.some((b) => b.penalty > 0));
});

test('Two-Layer Row Policy — MOBILE 100,000 rows: exact 1,000,000 Layer 1 total + 30,000 spread sample across entire date range', () => {
  const totalDataRows = 100_000;
  const channels = ['Web', 'App', 'Partner', 'Direct'];
  // Deliberately date-sorted across 10 months to prove mobile takes a SPREAD sample, NEVER first 30,000 rows
  const lines = new Array<string>(totalDataRows + 1);
  lines[0] = 'row_id,order_date,channel,amount,score,units';
  for (let i = 0; i < totalDataRows; i++) {
    const monthIdx = Math.min(10, Math.floor((i / totalDataRows) * 10) + 1); // 01..10 sorted ascending!
    const month = String(monthIdx).padStart(2, '0');
    const day = String((i % 28) + 1).padStart(2, '0');
    const channel = channels[i % channels.length];
    const score = i % 200 === 0 ? 950 : 30 + (i % 40);
    // Inject 1,000 blanks in score across the full file to check full-file Layer 1 missing count
    const scoreCell = i % 100 === 0 ? '' : String(score);
    lines[i + 1] = `M-${i + 1},2025-${month}-${day},${channel},10,${scoreCell},${1 + (i % 5)}`;
  }

  const ds = parseCsvText(lines.join('\n'), 'mobile_100k.csv');
  const report = runAutoAnalysis(ds, {}, { isMobile: true });

  // Layer 1 headline totals MUST be exact across ALL 100,000 rows!
  assert.equal(report.rowCountClean, totalDataRows);
  assert.equal(report.primaryMetric?.exactValue, 1_000_000);
  assert.equal(report.layer1?.columns.amount?.sum, 1_000_000);
  assert.equal(report.layer1?.missingCellsTotal, 1_000, 'Missing count must be exact full-file Layer 1 count');

  // Layer 2 detail on mobile >30k uses a 30,000-row SPREAD sample
  assert.ok(report.detailSampling !== undefined, 'Expected mobile detailSampling above 30,000 rows');
  assert.equal(report.detailSampling.totalRows, totalDataRows);
  assert.equal(report.detailSampling.sampledRows, 30_000);
  assert.equal(report.detailSampling.device, 'mobile');
  assert.equal(report.cleanedRows.length, 30_000);

  // Spread verification: sampled rows MUST include BOTH earliest (Jan) and latest (Oct) months!
  const firstSampleDate = String(report.cleanedRows[0].order_date);
  const lastSampleDate = String(report.cleanedRows[report.cleanedRows.length - 1].order_date);
  assert.ok(firstSampleDate.startsWith('2025-01-'), `Expected earliest period in spread sample, got ${firstSampleDate}`);
  assert.ok(lastSampleDate.startsWith('2025-10-'), `Expected latest period in spread sample, got ${lastSampleDate}`);

  // Exact mobile notice wording in HTML report & CSV export contains sampled rows
  const expectedNotice = formatMobileSamplingNotice(100_000, 30_000);
  assert.equal(
    expectedNotice,
    'Totals from all 1,00,000 rows · Charts and detail from a representative sample of 30,000 rows (mobile).'
  );
  const html = buildPrintableHtmlReport(report);
  assert.ok(html.includes(expectedNotice), 'Expected exact mobile notice in HTML report');
  assert.equal(buildCleanedCsv(report).split('\n').length, 30_001);
  assert.equal(
    report.insights.some((i) => i.kind === 'dominance'),
    false,
    'Balanced 25%-each channels must never trigger a false >40% dominance insight on mobile'
  );
});

test('Two-Layer Row Policy — MOBILE 20,000 rows: full detail, NO sampling label', () => {
  const totalDataRows = 20_000;
  const lines = new Array<string>(totalDataRows + 1);
  lines[0] = 'row_id,category,amount';
  for (let i = 0; i < totalDataRows; i++) {
    lines[i + 1] = `S-${i + 1},${i % 2 === 0 ? 'A' : 'B'},10`;
  }
  const ds = parseCsvText(lines.join('\n'), 'mobile_20k.csv');
  const report = runAutoAnalysis(ds, {}, { isMobile: true });

  assert.equal(report.rowCountClean, totalDataRows);
  assert.equal(report.cleanedRows.length, totalDataRows);
  assert.equal(report.detailSampling, undefined, 'Mobile <= 30,000 rows must NOT sample');
  assert.equal(report.primaryMetric?.exactValue, 200_000);
  assert.ok(!/sample of/i.test(buildPrintableHtmlReport(report)));
});

test('Streaming chunked CSV File analysis emits live row progress and preserves exact totals + memory safety detection', async () => {
  const totalDataRows = 25_000;
  const lines = new Array<string>(totalDataRows + 1);
  lines[0] = 'row_id,category,amount,score';
  for (let i = 0; i < totalDataRows; i++) {
    lines[i + 1] = `F-${i + 1},${i % 3 === 0 ? 'X' : 'Y'},10,${50 + (i % 20)}`;
  }
  const file = new File([lines.join('\n')], 'stream_25k.csv', { type: 'text/csv' });
  const progressEvents: number[] = [];

  const { report } = await analyzeUploadedFile(file, {
    isMobile: false,
    onProgress: (p) => progressEvents.push(p.processedRows),
  });

  assert.equal(report.rowCountClean, totalDataRows);
  assert.equal(report.primaryMetric?.exactValue, 250_000);
  assert.ok(progressEvents.some((n) => n >= 20_000), 'Expected live progress events reaching >= 20,000 rows');

  // Honest memory safety valve checks
  assert.equal(isMemoryError(new RangeError('Array buffer allocation failed')), true);
  assert.equal(
    MEMORY_SAFETY_ERROR_MESSAGE,
    "This file is too large for this device's browser memory. Try the free local version on a computer, or split the file into smaller parts."
  );
});

test('HTML report export follows selected Dashboard style and strictly omits hidden Customise sections', () => {
  const report = runAutoAnalysis(buildEcommerceSample());

  // Executive style: short executive report, max 3 insights, max 2 charts, keeps Data Health & basis
  const execHtml = buildPrintableHtmlReport(report, {
    style: 'executive',
    sections: { ...DEFAULT_SECTION_VISIBILITY },
  });
  assert.ok(execHtml.includes('AutoAnalyst Executive Report'));
  assert.ok(execHtml.includes('data-dashboard-style="executive"'));
  assert.ok(execHtml.includes('Data Health Score'));
  assert.ok(execHtml.includes('Top Insights'));
  assert.ok(!execHtml.includes('Column Explorer'));
  assert.ok(!execHtml.includes('Data Preview'));
  const execInsightCards = (execHtml.match(/class="insight-card"/g) ?? []).length;
  const execChartCards = (execHtml.match(/class="chart-card"/g) ?? []).length;
  assert.ok(execInsightCards <= 3, `Executive should export <= 3 insights, got ${execInsightCards}`);
  assert.ok(execChartCards <= 2, `Executive should export <= 2 charts, got ${execChartCards}`);

  // Analyst style with Manager Questions & Correlations hidden: those sections vanish completely
  const analystFilteredHtml = buildPrintableHtmlReport(report, {
    style: 'analyst',
    sections: {
      ...DEFAULT_SECTION_VISIBILITY,
      questions: false,
      correlations: false,
      dataPreview: false,
    },
  });
  assert.ok(analystFilteredHtml.includes('AutoAnalyst Full Analyst Report'));
  assert.ok(!analystFilteredHtml.includes('Manager Questions'));
  assert.ok(!analystFilteredHtml.includes('Correlations'));
  assert.ok(!analystFilteredHtml.includes('Data Preview'));
  assert.ok(analystFilteredHtml.includes('Key Insights'));
  assert.ok(analystFilteredHtml.includes('Column Explorer'));
  assert.ok(analystFilteredHtml.includes('Data Health Score'));
});

test('Paste Data auto-detects tab, comma, semicolon, pipe separators, labels pasted-data, and rejects malformed text safely', () => {
  const tsv = [
    'order_id\tcity\tcategory\tamount_inr',
    'ORD-1\tMumbai\tElectronics\t₹4,500',
    'ORD-2\tDelhi\tFashion\t₹1,800',
    'ORD-3\tPune\tElectronics\t₹6,200',
  ].join('\n');
  const parsedTsv = parsePastedTableText(tsv);
  assert.equal(parsedTsv.fileName, 'pasted-data');
  assert.deepEqual(parsedTsv.columns, ['order_id', 'city', 'category', 'amount_inr']);
  assert.equal(parsedTsv.rows.length, 3);

  const report = runAutoAnalysis(parsedTsv);
  assert.equal(report.fileName, 'pasted-data');
  assert.equal(report.rowCountClean, 3);

  const semicolonText = 'city;orders;revenue\nMumbai;12;45000\nPune;8;28000';
  const parsedSemi = parsePastedTableText(semicolonText);
  assert.equal(parsedSemi.fileName, 'pasted-data');
  assert.equal(parsedSemi.columns.length, 3);

  const pipeText = 'city|orders|revenue\nMumbai|12|45000\nPune|8|28000';
  const parsedPipe = parsePastedTableText(pipeText);
  assert.equal(parsedPipe.columns.length, 3);

  assert.throws(() => parsePastedTableText('   '), FriendlyFileError);
  assert.throws(() => parsePastedTableText('only_one_row_no_data'), FriendlyFileError);
  assert.throws(() => parsePastedTableText('singlecol\nval1\nval2'), FriendlyFileError);
  assert.throws(() => parsePastedTableText('a,b\n1,2'), FriendlyFileError);
});

test('New chart types: E-Commerce includes box_plot + donut, Banking includes correlation_heatmap, HTML export renders all SVGs, and PNG filenames slugify cleanly', () => {
  const ecomReport = runAutoAnalysis(buildEcommerceSample());
  const boxPlot = ecomReport.charts.find((c) => c.kind === 'box_plot');
  const donut = ecomReport.charts.find((c) => c.kind === 'donut');

  assert.ok(boxPlot && boxPlot.boxPlot, 'Expected box_plot on E-Commerce sample');
  assert.ok(boxPlot.boxPlot.outlierCount > 0, 'Expected flagged outliers in E-Commerce box plot');
  const bpTakeaway = buildChartTakeaway(boxPlot);
  assert.ok(bpTakeaway.toLowerCase().includes('median'), `Expected median in box plot takeaway: ${bpTakeaway}`);
  assert.ok(bpTakeaway.toLowerCase().includes('outlier'), `Expected outlier count in box plot takeaway: ${bpTakeaway}`);

  assert.ok(donut && donut.donutTotal && donut.donutTotal > 0, 'Expected donut chart on E-Commerce sample');
  assert.ok(donut.data.length >= 2 && donut.data.length <= 6);
  const donutTakeaway = buildChartTakeaway(donut);
  assert.ok(donutTakeaway.includes('%'), `Expected percentage in donut takeaway: ${donutTakeaway}`);

  const bankReport = runAutoAnalysis(buildBankingSample());
  const heatmap = bankReport.charts.find((c) => c.kind === 'correlation_heatmap');
  assert.ok(heatmap && heatmap.heatmap, 'Expected correlation_heatmap on Banking sample');
  assert.ok(heatmap.heatmap.labels.length >= 3);
  assert.equal(heatmap.heatmap.matrix[0][0], 1);
  assert.ok(heatmap.heatmap.strongestPair, 'Expected strongestPair on Banking correlation heatmap');
  const hmTakeaway = buildChartTakeaway(heatmap);
  assert.ok(hmTakeaway.includes('r ='), `Expected r value in heatmap takeaway: ${hmTakeaway}`);

  // HTML export renders inline SVGs for box_plot, donut, and correlation_heatmap
  const ecomHtml = buildPrintableHtmlReport(ecomReport, {
    style: 'analyst',
    sections: { ...DEFAULT_SECTION_VISIBILITY },
  });
  assert.ok(ecomHtml.includes(boxPlot.title.replace(/&/g, '&amp;')));
  assert.ok(ecomHtml.includes(donut.title.replace(/&/g, '&amp;')));
  assert.ok(ecomHtml.includes('Median '));

  const bankHtml = buildPrintableHtmlReport(bankReport, {
    style: 'analyst',
    sections: { ...DEFAULT_SECTION_VISIBILITY },
  });
  assert.ok(bankHtml.includes(heatmap.title));
  assert.ok(bankHtml.includes('1.00'));

  // PNG filename slugification
  assert.equal(slugifyChartTitle('Revenue Over Time'), 'revenue-over-time.png');
  assert.equal(slugifyChartTitle('Spread & Outliers of Price'), 'spread-outliers-of-price.png');
});




