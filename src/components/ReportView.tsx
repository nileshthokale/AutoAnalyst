import { formatIndianNumber } from '../engine/formatters';
import type { AnalysisReport, ColumnType } from '../engine/types';
import { AnimatedNumber } from './AnimatedNumber';
import { ColumnExplorerSection } from './ColumnExplorerSection';
import { DownloadsSection } from './DownloadsSection';
import { HealthScoreSection } from './HealthScoreSection';
import { InteractiveChartsSection } from './InteractiveChartsSection';
import { KeyInsightsSection } from './KeyInsightsSection';
import { ManagerQuestionsSection } from './ManagerQuestionsSection';
import { HeroBlock, HeroLines, ScrollReveal } from './MotionPrimitives';
import { SignalsSection } from './SignalsSection';

interface ReportViewProps {
  report: AnalysisReport;
  overrides: Record<string, ColumnType | 'SKIP'>;
  onOverrideColumn: (colName: string, newType: ColumnType | 'SKIP') => void;
  onResetOverrides: () => void;
  onAnalyseNewFile: () => void;
}

const SECTION_PILLS = [
  { href: '#section-questions', label: '01 Questions' },
  { href: '#section-insights', label: '02 Insights' },
  { href: '#section-signals', label: '03 Signals' },
  { href: '#section-charts', label: '04 Charts' },
  { href: '#section-health', label: '05 Health' },
  { href: '#section-explorer', label: '06 Columns' },
  { href: '#section-downloads', label: '07 Exports' },
];

export function ReportView({
  report,
  overrides,
  onOverrideColumn,
  onResetOverrides,
  onAnalyseNewFile,
}: ReportViewProps) {
  const fileNameNode = report.fileName.split('_').map((part, idx, arr) => (
    <span key={idx}>
      {part}
      {idx < arr.length - 1 && (
        <>
          _<wbr />
        </>
      )}
    </span>
  ));

  const leadInsight = report.insights[0] ?? null;
  const fallbackHeadline = report.managerQuestions[0]?.answer ?? null;

  const metadataRows = [
    { key: 'File', value: `${report.fileName} (${report.fileFormat})` },
    {
      key: 'Rows',
      value: report.samplingInfo
        ? `${formatIndianNumber(report.rowCountClean)} clean (sampled from ${formatIndianNumber(report.samplingInfo.totalRows)})`
        : report.rowCountRaw !== report.rowCountClean
          ? `${formatIndianNumber(report.rowCountClean)} clean (from ${formatIndianNumber(report.rowCountRaw)} raw)`
          : `${formatIndianNumber(report.rowCountClean)} clean ${report.entityNoun}`,
    },
    {
      key: 'Columns',
      value: `${report.columnCount} total · ${report.charts.length} charts · ${report.skippedColumns.length} skipped`,
    },
    {
      key: 'Health',
      value: `${report.health.score}/100 · ${report.health.label} (${report.health.completenessPct}% complete)`,
    },
    {
      key: 'Period',
      value: report.dateRangeLabel ?? 'No date range column detected',
    },
    {
      key: 'Domain',
      value: `${report.industry} (${report.industryConfidence}% match)`,
    },
  ];

  return (
    <main>
      {/* Band 1: Dashboard Overview, Serif Headline Insight & Case-Study Metadata Table */}
      <section className="band-primary pt-24 md:pt-32 xl:pt-40 pb-14 md:pb-20 xl:pb-28">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div>
            {/* Top header & action pills */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 sm:gap-8">
              <div className="min-w-0 max-w-[50rem]">
                <HeroBlock delay={0.02} y={12}>
                  <p className="meta-key">
                    Dashboard · {report.industry} · {report.fileFormat}
                  </p>
                </HeroBlock>

                <HeroLines
                  lines={[fileNameNode]}
                  className="mt-3 sm:mt-4 type-hero break-words"
                  baseDelay={0.07}
                />
              </div>

              <HeroBlock
                delay={0.2}
                y={14}
                className="no-print flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 shrink-0"
              >
                <a
                  href="#section-downloads"
                  className="w-full sm:w-auto h-12 px-6 rounded-full btn-invert-solid text-sm sm:text-xs font-medium tracking-[0.03em] inline-flex items-center justify-center whitespace-nowrap"
                >
                  Open in Power BI / Export ↓
                </a>
                <button
                  type="button"
                  onClick={onAnalyseNewFile}
                  className="w-full sm:w-auto h-12 px-6 rounded-full btn-invert-subtle text-sm sm:text-xs tracking-[0.03em] inline-flex items-center justify-center whitespace-nowrap cursor-pointer"
                >
                  Analyse another file
                </button>
              </HeroBlock>
            </div>

            {/* Pill Section Navigation */}
            <HeroBlock delay={0.24} y={12}>
              <nav
                aria-label="Dashboard sections"
                className="no-print mt-8 sm:mt-10 flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0"
              >
                {SECTION_PILLS.map((pill) => (
                  <a
                    key={pill.href}
                    href={pill.href}
                    className="min-h-[44px] xl:min-h-0 xl:h-9 px-4 rounded-full bg-[var(--band-alt)] border border-[var(--line-hairline)] hover:bg-[var(--band-inv-bg)] hover:text-[var(--band-inv-fg)] hover:border-[var(--band-inv-bg)] text-xs tracking-[0.03em] text-[var(--band-secondary)] inline-flex items-center shrink-0 transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] whitespace-nowrap"
                  >
                    {pill.label}
                  </a>
                ))}
              </nav>
            </HeroBlock>

            {/* Sampling notice when a large file was evenly sampled */}
            {report.samplingInfo && (
              <HeroBlock delay={0.26} y={14}>
                <div
                  role="status"
                  className="mt-6 sm:mt-8 rounded-[16px] aurora-panel border border-[var(--line-hairline)] px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2"
                >
                  <p className="text-sm sm:text-base tabular-nums text-[#111114] dark:text-[#F7F3EA]">
                    Large file — analysed a sample of{' '}
                    {formatIndianNumber(report.samplingInfo.sampledRows)} of{' '}
                    {formatIndianNumber(report.samplingInfo.totalRows)} rows.
                  </p>
                  <span className="meta-key text-[#111114]/70 dark:text-[#F7F3EA]/70 shrink-0">
                    Evenly sampled across full file
                  </span>
                </div>
              </HeroBlock>
            )}

            {/* Editorial Headline Insight in Cream Serif + Case-Study Hairline Metadata Table */}
            <div className="mt-8 sm:mt-10 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
              {(leadInsight || fallbackHeadline) && (
                <HeroBlock
                  delay={0.28}
                  y={18}
                  className="lg:col-span-7 atmospheric-panel rounded-[24px] p-6 md:p-8 xl:p-12 flex flex-col justify-between"
                >
                  <div>
                    <p className="meta-key text-[#9E9990]">
                      {leadInsight
                        ? `Headline Finding · ${leadInsight.categoryLabel}`
                        : 'Executive Summary'}
                    </p>
                    <h2 className="mt-4 sm:mt-5 font-serif-display text-2xl sm:text-3xl lg:text-4xl xl:text-[2.65rem] leading-[1.14] sm:leading-[1.1] text-[#F7F3EA]">
                      {leadInsight ? leadInsight.headline : fallbackHeadline}
                    </h2>
                    {leadInsight && (
                      <p className="mt-4 sm:mt-5 text-[15px] sm:text-base text-[#C5C0B5] leading-relaxed max-w-[38rem]">
                        {leadInsight.explanation}
                      </p>
                    )}
                  </div>

                  {leadInsight && (
                    <p className="mt-6 sm:mt-8 pt-4 sm:pt-5 border-t border-[#F7F3EA]/12 text-xs text-[#9E9990]">
                      {leadInsight.basis}
                    </p>
                  )}
                </HeroBlock>
              )}

              {/* Case-study hairline metadata table: FILE / ROWS / COLUMNS / HEALTH / PERIOD / DOMAIN */}
              <HeroBlock
                delay={0.34}
                y={18}
                className={`${
                  leadInsight || fallbackHeadline ? 'lg:col-span-5' : 'lg:col-span-12'
                } rounded-[24px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 md:p-8 xl:p-10 flex flex-col justify-center`}
              >
                <p className="meta-key mb-4 sm:mb-5">Dataset Specifications</p>
                <dl className="meta-table">
                  {metadataRows.map((row) => (
                    <div
                      key={row.key}
                      className="meta-row py-3 sm:py-3.5 flex items-baseline justify-between gap-4 sm:gap-6"
                    >
                      <dt className="meta-key shrink-0">{row.key}</dt>
                      <dd className="text-sm text-[var(--band-fg)] text-right tabular-nums break-all sm:break-words min-w-0">
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </HeroBlock>
            </div>

            {/* Top KPI Row: 2×2 on phones & tablets (768–1023px), 4-column on 1024px+ */}
            <div className="mt-5 sm:mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <HeroBlock
                delay={0.36}
                y={18}
                className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-4 md:p-5 xl:p-7 flex flex-col justify-between min-w-0"
              >
                <div className="meta-key">Clean Rows</div>
                <div className="mt-3 sm:mt-4 text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-light tracking-[-0.03em] text-[var(--band-fg)] leading-none tabular-nums">
                  <AnimatedNumber
                    value={report.rowCountClean}
                    formatter={(v) => formatIndianNumber(Math.round(v))}
                  />
                </div>
                <div className="mt-3 sm:mt-4 text-xs text-[var(--band-secondary)] tabular-nums">
                  {report.samplingInfo
                    ? `Sampled from ${formatIndianNumber(report.samplingInfo.totalRows)} total rows`
                    : report.rowCountRaw !== report.rowCountClean
                      ? `From ${formatIndianNumber(report.rowCountRaw)} raw rows`
                      : `All ${formatIndianNumber(report.rowCountClean)} ${report.entityNoun} clean`}
                </div>
              </HeroBlock>

              <HeroBlock
                delay={0.41}
                y={18}
                className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-4 md:p-5 xl:p-7 flex flex-col justify-between min-w-0"
              >
                <div className="meta-key">Columns</div>
                <div className="mt-3 sm:mt-4 text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-light tracking-[-0.03em] text-[var(--band-fg)] leading-none tabular-nums">
                  <AnimatedNumber value={report.columnCount} />
                </div>
                <div className="mt-3 sm:mt-4 text-xs text-[var(--band-secondary)] tabular-nums">
                  {report.charts.length} charts · {report.skippedColumns.length} skipped
                </div>
              </HeroBlock>

              <HeroBlock
                delay={0.46}
                y={18}
                className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-4 md:p-5 xl:p-7 flex flex-col justify-between min-w-0"
              >
                <div className="meta-key">Data Health Score</div>
                <div className="mt-3 sm:mt-4 text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-light tracking-[-0.03em] text-[var(--band-fg)] leading-none tabular-nums">
                  <AnimatedNumber value={report.health.score} />
                  <span className="text-sm sm:text-lg text-[var(--band-muted)] ml-1">/100</span>
                </div>
                <div className="mt-3 sm:mt-4 text-xs text-[var(--band-secondary)]">
                  {report.health.label} · {report.health.completenessPct}% complete
                </div>
              </HeroBlock>

              <HeroBlock
                delay={0.51}
                y={18}
                className="rounded-[16px] aurora-panel border border-[var(--line-hairline)] p-4 md:p-5 xl:p-7 flex flex-col justify-between min-w-0"
              >
                <div className="meta-key text-[#111114]/65 dark:text-[#F7F3EA]/70">
                  {report.primaryMetric ? report.primaryMetric.label : 'Primary Measure'}
                </div>
                <div className="mt-3 sm:mt-4 text-xl md:text-2xl lg:text-3xl xl:text-4xl font-light tracking-[-0.03em] text-[#111114] dark:text-[#F7F3EA] leading-tight sm:leading-none tabular-nums break-words">
                  {report.primaryMetric ? report.primaryMetric.formattedValue : '—'}
                </div>
                <div className="mt-3 sm:mt-4 text-xs text-[#111114]/70 dark:text-[#F7F3EA]/75">
                  {report.primaryMetric
                    ? report.primaryMetric.sublabel
                    : 'No numeric total column parsed'}
                </div>
              </HeroBlock>
            </div>

            {/* Money Summary: shows totals for EVERY parsed money column so none is ever hidden */}
            {(report.moneySummary.length >= 2 ||
              (report.moneySummary.length === 1 &&
                !report.primaryMetric?.formattedValue.includes('₹'))) && (
              <ScrollReveal
                y={18}
                className="mt-5 sm:mt-6 rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-8"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4 sm:mb-5">
                  <span className="meta-key text-[var(--band-fg)]">
                    Money Summary · All {report.moneySummary.length} currency{' '}
                    {report.moneySummary.length === 1 ? 'column' : 'columns'}
                  </span>
                  <span className="text-xs text-[var(--band-muted)]">
                    Totals across {formatIndianNumber(report.rowCountClean)} clean {report.entityNoun}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {report.moneySummary.map((item) => (
                    <div
                      key={item.columnName}
                      className="rounded-[10px] bg-[var(--band-bg)] border border-[var(--line-hairline)] px-4 sm:px-5 py-4 flex flex-col justify-between"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs text-[var(--band-secondary)] truncate">
                          {item.label}
                        </span>
                        {item.isPrimary && (
                          <span className="meta-key text-[var(--band-chart-primary)] shrink-0">
                            Primary
                          </span>
                        )}
                      </div>
                      <div className="mt-2 text-2xl font-light tracking-[-0.02em] text-[var(--band-fg)] leading-tight tabular-nums">
                        {item.formattedTotal}
                      </div>
                      <div className="mt-1.5 text-xs text-[var(--band-muted)] tabular-nums">
                        Avg {item.formattedMean}
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollReveal>
            )}
          </div>
        </div>
      </section>

      {/* 01. Manager Questions & Period Comparison — Band Contrast */}
      <ManagerQuestionsSection report={report} bandClass="band-contrast" sectionNumber="01" />

      {/* 02. Key Insights — Band Primary */}
      <KeyInsightsSection report={report} bandClass="band-primary" sectionNumber="02" />

      {/* 03. Anomaly Alerts & Top Correlations — Band Contrast */}
      <SignalsSection report={report} bandClass="band-contrast" />

      {/* 04. Automatic Charts — Band Primary */}
      <InteractiveChartsSection report={report} bandClass="band-primary" sectionNumber="04" />

      {/* 05. Data Health Score & Cleaning Summary — Band Contrast */}
      <HealthScoreSection report={report} bandClass="band-contrast" sectionNumber="05" />

      {/* 06. Column Explorer & Full Data Preview — Band Primary */}
      <ColumnExplorerSection
        report={report}
        overrides={overrides}
        onOverrideColumn={onOverrideColumn}
        onResetOverrides={onResetOverrides}
        bandClass="band-primary"
        sectionNumber="06"
      />

      {/* 07. Power BI & Download Centre — Band Primary */}
      <DownloadsSection report={report} bandClass="band-primary" sectionNumber="07" />
    </main>
  );
}
