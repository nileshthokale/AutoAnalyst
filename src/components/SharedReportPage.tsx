import { memo, useEffect, useState } from 'react';
import { formatIndianNumber } from '../engine/formatters';
import {
  decodeSharedReport,
  SHARE_BROKEN_MESSAGE,
} from '../engine/shareCodec';
import type { AnalysisReport } from '../engine/types';
import { AnimatedNumber } from './AnimatedNumber';
import { HealthScoreSection } from './HealthScoreSection';
import { TopProductsSection } from './TopProductsSection';
import { InteractiveChartsSection } from './InteractiveChartsSection';
import { KeyInsightsSection } from './KeyInsightsSection';
import { ManagerQuestionsSection } from './ManagerQuestionsSection';
import { HeroBlock, HeroLines } from './MotionPrimitives';
import { SignalsSection } from './SignalsSection';

interface SharedReportPageProps {
  onAnalyseOwnFile: () => void;
}

type SharedViewState =
  | { status: 'loading' }
  | { status: 'ready'; report: AnalysisReport }
  | { status: 'error'; message: string };

export const SharedReportPage = memo(function SharedReportPage({
  onAnalyseOwnFile,
}: SharedReportPageProps) {
  const [state, setState] = useState<SharedViewState>({ status: 'loading' });

  useEffect(() => {
    let active = true;

    const decodeCurrentHash = async () => {
      if (typeof window === 'undefined') return;
      const res = await decodeSharedReport(window.location.hash);
      if (!active) return;
      if (res.ok) {
        setState({ status: 'ready', report: res.report });
      } else {
        setState({ status: 'error', message: res.message || SHARE_BROKEN_MESSAGE });
      }
    };

    void decodeCurrentHash();
    const onHashChange = () => {
      setState({ status: 'loading' });
      void decodeCurrentHash();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      active = false;
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  if (state.status === 'loading') {
    return (
      <main className="band-primary min-h-[70svh] flex items-center justify-center px-6 pt-28 pb-20">
        <p className="meta-key">Opening shared report…</p>
      </main>
    );
  }

  if (state.status === 'error') {
    return (
      <main className="band-primary min-h-[72svh] pt-28 md:pt-36 pb-20">
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 lg:px-8">
          <div
            role="alert"
            data-testid="shared-report-error"
            className="rounded-[24px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-7 sm:p-10 md:p-12"
          >
            <p className="meta-key">Shared Report</p>
            <h1 className="mt-3 font-serif-display text-3xl sm:text-4xl text-[var(--band-fg)] leading-tight">
              {state.message}
            </h1>
            <p className="mt-4 text-sm sm:text-base text-[var(--band-secondary)] leading-relaxed">
              The link may have been cut short when copied, or it may have been modified. Ask the
              sender to copy the full link again, or analyse a dataset in your own browser.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onAnalyseOwnFile}
                data-testid="shared-error-home-btn"
                className="h-12 px-6 rounded-full btn-invert-solid text-sm sm:text-xs font-medium cursor-pointer"
              >
                Analyse your own file
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const { report } = state;
  const leadInsight = report.insights[0] ?? null;
  const fallbackHeadline = report.managerQuestions[0]?.answer ?? null;
  const hasSignals = report.anomalyAlerts.length > 0 || report.topCorrelations.length > 0;
  const rowCountLabel =
    report.rowCountRaw !== report.rowCountClean
      ? `${formatIndianNumber(report.rowCountClean)} clean rows (from ${formatIndianNumber(report.rowCountRaw)} raw)`
      : `${formatIndianNumber(report.rowCountClean)} clean ${report.entityNoun}`;

  return (
    <main data-testid="shared-report-page">
      {/* Shared banner + Report header + KPIs + Headline */}
      <section className="band-primary pt-24 md:pt-32 xl:pt-36 pb-14 md:pb-20 xl:pb-24">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 space-y-6">
          {/* Shared report notice banner */}
          <div
            role="status"
            data-testid="shared-report-banner"
            className="no-print rounded-[16px] sm:rounded-full aurora-panel border border-[var(--line-hairline)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <p className="text-xs sm:text-sm font-medium text-[#111114] dark:text-[#F7F3EA]">
              Shared report · Made with AutoAnalyst
            </p>
            <button
              type="button"
              onClick={onAnalyseOwnFile}
              data-testid="shared-analyse-own-btn"
              className="h-9 px-4 rounded-full nav-pill-solid text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              Analyse your own file
            </button>
          </div>

          {/* Title & metadata */}
          <div className="pt-2">
            <HeroBlock delay={0.02} y={12}>
              <p className="meta-key">
                Shared Analysis · {report.industry} · {report.fileFormat}
              </p>
            </HeroBlock>
            <HeroLines
              lines={[
                report.fileName.split('_').map((part, idx, arr) => (
                  <span key={idx}>
                    {part}
                    {idx < arr.length - 1 && (
                      <>
                        _<wbr />
                      </>
                    )}
                  </span>
                )),
              ]}
              className="mt-3 sm:mt-4 type-hero break-words"
              baseDelay={0.05}
            />
            <p className="mt-3 text-sm text-[var(--band-secondary)] tabular-nums">
              {rowCountLabel} · {report.columnCount} columns · Health {report.health.score}/100 (
              {report.health.label})
            </p>
          </div>

          {/* Exact KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div
              data-testid="shared-primary-metric-card"
              className="rounded-[20px] aurora-panel border border-[var(--line-hairline)] p-5 md:p-6 xl:p-8 flex flex-col justify-between min-w-0"
            >
              <div className="meta-key text-[#111114]/70 dark:text-[#F7F3EA]/70">
                {report.primaryMetric ? report.primaryMetric.label : 'Primary Measure'}
              </div>
              <div
                title={report.primaryMetric?.formattedExactValue}
                className="mt-3 sm:mt-4 text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-light tracking-[-0.03em] text-[#111114] dark:text-[#F7F3EA] leading-tight sm:leading-none tabular-nums break-words"
              >
                {report.primaryMetric ? report.primaryMetric.formattedValue : '—'}
              </div>
              <div className="mt-3 sm:mt-4 text-xs text-[#111114]/75 dark:text-[#F7F3EA]/75 tabular-nums">
                {report.primaryMetric ? (
                  <>
                    {report.primaryMetric.formattedExactValue &&
                      report.primaryMetric.formattedExactValue !==
                        report.primaryMetric.formattedValue && (
                        <span className="block font-medium text-[#111114] dark:text-[#F7F3EA] mb-0.5">
                          Exact {report.primaryMetric.formattedExactValue}
                        </span>
                      )}
                    <span>{report.primaryMetric.sublabel}</span>
                  </>
                ) : (
                  'No numeric total column parsed'
                )}
              </div>
            </div>

            <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 md:p-6 xl:p-8 flex flex-col justify-between min-w-0">
              <div className="meta-key">Data Health Score</div>
              <div className="mt-3 sm:mt-4 text-3xl md:text-4xl xl:text-5xl font-light tracking-[-0.03em] text-[var(--band-fg)] leading-none tabular-nums">
                <AnimatedNumber value={report.health.score} />
                <span className="text-sm sm:text-lg text-[var(--band-muted)] ml-1">/100</span>
              </div>
              <div className="mt-3 sm:mt-4 text-xs text-[var(--band-secondary)]">
                {report.health.label} · {report.health.completenessPct}% complete
              </div>
            </div>

            <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 md:p-6 xl:p-8 flex flex-col justify-between min-w-0">
              <div className="meta-key">Clean Rows</div>
              <div className="mt-3 sm:mt-4 text-3xl md:text-4xl xl:text-5xl font-light tracking-[-0.03em] text-[var(--band-fg)] leading-none tabular-nums">
                <AnimatedNumber
                  value={report.rowCountClean}
                  formatter={(v) => formatIndianNumber(Math.round(v))}
                />
              </div>
              <div className="mt-3 sm:mt-4 text-xs text-[var(--band-secondary)] tabular-nums">
                {report.columnCount} columns · {report.industry}
              </div>
            </div>

            <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 md:p-6 xl:p-8 flex flex-col justify-between min-w-0">
              <div className="meta-key">Period Covered</div>
              <div className="mt-3 sm:mt-4 text-xl md:text-2xl xl:text-3xl font-light tracking-[-0.02em] text-[var(--band-fg)] leading-snug tabular-nums break-words">
                {report.dateRangeLabel ?? `${report.industryConfidence}% ${report.industry}`}
              </div>
              <div className="mt-3 sm:mt-4 text-xs text-[var(--band-secondary)]">
                {report.charts.length} visuals · {report.anomalyAlerts.length} alerts
              </div>
            </div>
          </div>

          {/* Money Summary (when present) */}
          {(report.moneySummary.length >= 2 ||
            (report.moneySummary.length === 1 &&
              !report.primaryMetric?.formattedValue.includes('₹'))) && (
            <div className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-8">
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
            </div>
          )}

          {/* Headline Finding */}
          {(leadInsight || fallbackHeadline) && (
            <div className="atmospheric-panel rounded-[24px] p-6 md:p-10 xl:p-14 flex flex-col justify-between">
              <div>
                <p className="meta-key text-[#9E9990]">
                  {leadInsight
                    ? `Headline Finding · ${leadInsight.categoryLabel}`
                    : 'Executive Summary'}
                </p>
                <h2 className="mt-4 sm:mt-5 font-serif-display text-2xl sm:text-4xl xl:text-[3rem] leading-[1.12] text-[#F7F3EA] max-w-[56rem]">
                  {leadInsight ? leadInsight.headline : fallbackHeadline}
                </h2>
                {leadInsight && (
                  <p className="mt-4 sm:mt-5 text-[15px] sm:text-lg text-[#C5C0B5] leading-relaxed max-w-[46rem]">
                    {leadInsight.explanation}
                  </p>
                )}
              </div>

              {leadInsight && (
                <p className="mt-6 sm:mt-8 pt-4 sm:pt-5 border-t border-[#F7F3EA]/12 text-xs text-[#9E9990]">
                  {leadInsight.basis}
                </p>
              )}
            </div>
          )}

          {/* Column names & types summary */}
          {report.columns.length > 0 && (
            <div className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                <p className="meta-key">Columns Included ({report.columns.length})</p>
                <span className="text-xs text-[var(--band-muted)]">
                  Column names &amp; detected types only
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {report.columns.map((col) => (
                  <span
                    key={col.name}
                    className="px-3 py-1.5 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)] text-xs text-[var(--band-fg)]"
                  >
                    {col.name}{' '}
                    <span className="text-[var(--band-muted)]">
                      · {col.skipped ? 'Skipped' : col.type}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Manager Questions & Period Comparison */}
      <ManagerQuestionsSection report={report} bandClass="band-contrast" sectionNumber="01" />

      {/* All Key Insights */}
      <KeyInsightsSection report={report} bandClass="band-primary" sectionNumber="02" />

      {/* Anomaly Alerts & Top Correlations */}
      {hasSignals && (
        <SignalsSection
          report={report}
          bandClass="band-contrast"
          sectionNumber="03"
          showAlerts={report.anomalyAlerts.length > 0}
          showCorrelations={report.topCorrelations.length > 0}
        />
      )}

      {/* Charts */}
      <InteractiveChartsSection
        report={report}
        bandClass={hasSignals ? 'band-primary' : 'band-contrast'}
        sectionNumber={hasSignals ? '04' : '03'}
      />

      {/* Top Products ranking — results only, no raw rows */}
      {report.topProducts && (
        <TopProductsSection
          report={report}
          bandClass={hasSignals ? 'band-contrast' : 'band-primary'}
          sectionNumber={hasSignals ? '05' : '04'}
        />
      )}

      {/* Health Score & Cleaning Summary */}
      <HealthScoreSection
        report={report}
        bandClass={hasSignals ? 'band-primary' : 'band-contrast'}
        sectionNumber={hasSignals ? '06' : '05'}
      />

      {/* Explicit raw-data-excluded notice in place of Column Explorer, Data Preview & Downloads */}
      <section
        aria-label="Raw data excluded notice"
        className={`${hasSignals ? 'band-primary' : 'band-contrast'} py-12 md:py-16`}
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div
            data-testid="shared-no-raw-data-note"
            className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] px-6 py-6 sm:px-8 sm:py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <p className="text-sm sm:text-base text-[var(--band-fg)]">
              Raw data isn't included in shared links — only the results.
            </p>
            <button
              type="button"
              onClick={onAnalyseOwnFile}
              className="h-11 px-5 rounded-full btn-invert-solid text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              Analyse your own file
            </button>
          </div>
        </div>
      </section>
    </main>
  );
});
