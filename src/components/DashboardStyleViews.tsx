import { Fragment, memo, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { buildChartTakeaway } from '../engine/dashboardPrefs';
import type {
  DashboardPreferences,
  DashboardSectionKey,
  DashboardStyle,
} from '../engine/dashboardPrefs';
import { formatIndianNumber, formatMeasure, formatPercent } from '../engine/formatters';
import { ALL_COLUMN_TYPES } from '../engine/types';
import type { AnalysisReport, ChartSpec, ColumnType } from '../engine/types';
import { formatMobileSamplingNotice } from '../engine/uploadLimits';
import { DashboardToolbar } from './DashboardToolbar';
import { DownloadsSection } from './DownloadsSection';
import { GatedContentBlur, GuestScrollGateCard } from './GuestScrollGateCard';
import { InteractiveChartCard } from './InteractiveChartsSection';

interface StyleViewCommonProps {
  report: AnalysisReport;
  prefs: DashboardPreferences;
  overrides: Record<string, ColumnType | 'SKIP'>;
  onOverrideColumn: (colName: string, newType: ColumnType | 'SKIP') => void;
  onResetOverrides: () => void;
  onRequireSignIn?: () => void;
  onShareLink?: () => void;
  guestScrollGate?: boolean;
  onGuestGateSignIn?: (method: 'google' | 'email') => void;
  readOnly?: boolean;
  exportsDisabledReason?: string;
}

const COMPACT_ROW_PAGE_SIZE = 50;

/* =========================================================================
 * VISUAL STYLE — Charts-first showcase with one-line takeaways, text minimised
 * ========================================================================= */
export const VisualDashboardView = memo(function VisualDashboardView({
  report,
  prefs,
  onRequireSignIn,
  onShareLink,
  guestScrollGate = false,
  onGuestGateSignIn,
  exportsDisabledReason,
}: StyleViewCommonProps) {
  const { sections } = prefs;
  const leadInsight = report.insights[0] ?? null;
  const freeVisualCharts = guestScrollGate ? report.charts.slice(0, 2) : report.charts;
  const gatedVisualCharts = guestScrollGate ? report.charts.slice(2) : [];
  const handleGateSignIn = (method: 'google' | 'email') => {
    if (onGuestGateSignIn) {
      onGuestGateSignIn(method);
    } else if (onRequireSignIn) {
      onRequireSignIn();
    }
  };

  // Wide tiles span both columns. A half tile left alone in its row (next
  // tile is wide, or it is last) also goes wide so no row has an empty half.
  const computeWideFlags = (charts: ChartSpec[], offset: number): boolean[] => {
    const wide = charts.map(
      (chart, i) =>
        chart.kind === 'line_trend' ||
        i + offset === 0 ||
        (chart.kind === 'correlation_heatmap' && (chart.heatmap?.labels.length ?? 0) >= 5)
    );
    let col = 0;
    for (let i = 0; i < charts.length; i++) {
      if (wide[i]) {
        col = 0;
        continue;
      }
      if (col === 1) {
        col = 0;
        continue;
      }
      if (i + 1 >= charts.length || wide[i + 1]) {
        wide[i] = true;
      } else {
        col = 1;
      }
    }
    return wide;
  };

  const renderVisualChartTile = (chart: ChartSpec, idx: number, isWide: boolean) => {
    return (
      <div key={chart.id} className={`h-full ${isWide ? 'lg:col-span-2' : ''}`}>
        <InteractiveChartCard
          chart={chart}
          index={idx}
          large
          takeaway={buildChartTakeaway(chart)}
          onRequireSignIn={onRequireSignIn}
          exportsDisabledReason={exportsDisabledReason}
        />
      </div>
    );
  };

  const GateWrap = guestScrollGate ? GatedContentBlur : Fragment;

  return (
    <div data-dashboard-view="visual">
      {/* Compact Visual KPI + Health Strip */}
      <section className="band-primary pb-10 md:pb-12">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-[16px] aurora-panel border border-[var(--line-hairline)] p-4 sm:p-5">
              <div className="meta-key text-[#111114]/70 dark:text-[#F7F3EA]/70">
                {report.primaryMetric ? report.primaryMetric.label : 'Primary Measure'}
              </div>
              <div className="mt-2 text-2xl sm:text-3xl font-light text-[#111114] dark:text-[#F7F3EA] tabular-nums">
                {report.primaryMetric ? report.primaryMetric.formattedValue : '—'}
              </div>
            </div>

            <div className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-4 sm:p-5">
              <div className="meta-key">Data Health Score</div>
              <div className="mt-2 text-2xl sm:text-3xl font-light text-[var(--band-fg)] tabular-nums">
                {report.health.score}
                <span className="text-sm text-[var(--band-muted)] ml-0.5">/100</span>
              </div>
              <div className="mt-1 text-xs text-[var(--band-muted)]">{report.health.label}</div>
            </div>

            <div className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-4 sm:p-5">
              <div className="meta-key">Clean Rows</div>
              <div className="mt-2 text-2xl sm:text-3xl font-light text-[var(--band-fg)] tabular-nums">
                {formatIndianNumber(report.rowCountClean)}
              </div>
              <div className="mt-1 text-xs text-[var(--band-muted)]">
                {report.charts.length} visuals generated
              </div>
            </div>

            <div className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-4 sm:p-5">
              <div className="meta-key">Headline</div>
              <p className="mt-2 text-sm text-[var(--band-fg)] leading-snug line-clamp-2">
                {leadInsight ? leadInsight.headline : report.managerQuestions[0]?.answer ?? report.industry}
              </p>
              {leadInsight && (
                <p className="mt-1 text-[11px] text-[var(--band-muted)] truncate">{leadInsight.basis}</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Large Charts-First Gallery */}
      {sections.charts && (
        <section id="section-charts" className="band-contrast py-14 md:py-20 xl:py-24">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
            <div className="flex flex-wrap items-baseline justify-between gap-3 mb-8 sm:mb-10">
              <div>
                <p className="meta-key mb-2">Visual Gallery</p>
                <h2 className="type-section">Every Chart at Full Scale</h2>
              </div>
              <p className="text-xs text-[var(--band-muted)]">
                {report.charts.length} interactive {report.charts.length === 1 ? 'visual' : 'visuals'} with one-line takeaways
              </p>
            </div>

            {freeVisualCharts.length === 0 ? (
              <div className="p-6 sm:p-10 rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] text-[var(--band-secondary)]">
                Not enough numeric or categorical columns were active to plot charts.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
                {freeVisualCharts.map((chart, idx) =>
                  renderVisualChartTile(chart, idx, computeWideFlags(freeVisualCharts, 0)[idx])
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {guestScrollGate && (
        <GuestScrollGateCard
          style="visual"
          bandClass="band-primary"
          onSignIn={handleGateSignIn}
        />
      )}

      <GateWrap>
      {guestScrollGate && sections.charts && gatedVisualCharts.length > 0 && (
        <section className="band-contrast py-14 md:py-20 xl:py-24">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
              {gatedVisualCharts.map((chart, idx) =>
                renderVisualChartTile(chart, idx + 2, computeWideFlags(gatedVisualCharts, 2)[idx])
              )}
            </div>
          </div>
        </section>
      )}

      {/* Minimised Text & Supporting Notes (Collapsible Strips) */}
      {(sections.insights ||
        sections.questions ||
        sections.alerts ||
        sections.correlations ||
        sections.health) && (
        <section className="band-primary py-12 md:py-16">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 space-y-4">
            <p className="meta-key">Supporting Notes (Minimised)</p>

            {sections.insights && report.insights.length > 0 && (
              <details
                id="section-insights"
                open
                className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-6"
              >
                <summary className="cursor-pointer font-medium text-base text-[var(--band-fg)] list-none flex items-center justify-between gap-4">
                  <span>Key Insights ({report.insights.length})</span>
                  <span className="meta-key">Toggle</span>
                </summary>
                <div className="mt-4 pt-4 border-t border-[var(--line-hairline)] grid grid-cols-1 md:grid-cols-2 gap-4">
                  {report.insights.map((ins) => (
                    <div key={ins.id} className="space-y-1">
                      <p className="text-sm font-medium text-[var(--band-fg)]">{ins.headline}</p>
                      <p className="text-xs text-[var(--band-muted)]">{ins.basis}</p>
                    </div>
                  ))}
                </div>
              </details>
            )}

            {sections.questions && report.managerQuestions.length > 0 && (
              <details
                id="section-questions"
                className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-6"
              >
                <summary className="cursor-pointer font-medium text-base text-[var(--band-fg)] list-none flex items-center justify-between gap-4">
                  <span>Manager Questions ({report.managerQuestions.length})</span>
                  <span className="meta-key">Expand</span>
                </summary>
                <div className="mt-4 pt-4 border-t border-[var(--line-hairline)] space-y-3">
                  {report.managerQuestions.map((q) => (
                    <div key={q.id} className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-3 border-b border-[var(--line-hairline)] last:border-b-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="text-xs text-[var(--band-muted)]">{q.question}</p>
                        <p className="text-sm text-[var(--band-fg)] mt-0.5">{q.answer}</p>
                        <p className="text-[11px] text-[var(--band-muted)] mt-1">{q.basis}</p>
                      </div>
                      <span className="text-base font-medium text-[var(--band-display)] tabular-nums shrink-0">
                        {q.highlightValue}
                      </span>
                    </div>
                  ))}
                </div>
              </details>
            )}

            {(sections.alerts || sections.correlations) &&
              (report.anomalyAlerts.length > 0 || report.topCorrelations.length > 0) && (
                <details
                  id="section-signals"
                  className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-6"
                >
                  <summary className="cursor-pointer font-medium text-base text-[var(--band-fg)] list-none flex items-center justify-between gap-4">
                    <span>
                      Signals · {sections.alerts ? `${report.anomalyAlerts.length} alerts` : ''}
                      {sections.alerts && sections.correlations ? ' · ' : ''}
                      {sections.correlations ? `${report.topCorrelations.length} correlations` : ''}
                    </span>
                    <span className="meta-key">Expand</span>
                  </summary>
                  <div className="mt-4 pt-4 border-t border-[var(--line-hairline)] grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    {sections.alerts &&
                      report.anomalyAlerts.map((a) => (
                        <div key={a.id}>
                          <p className="font-medium text-[var(--band-fg)]">
                            {a.columnLabel} ({formatIndianNumber(a.count)} alerts)
                          </p>
                          <p className="text-xs text-[var(--band-secondary)] mt-0.5">{a.summary}</p>
                        </div>
                      ))}
                    {sections.correlations &&
                      report.topCorrelations.map((c) => (
                        <div key={c.id}>
                          <p className="font-medium text-[var(--band-fg)]">
                            {c.colALabel} ↔ {c.colBLabel} ({c.strengthLabel})
                          </p>
                          <p className="text-xs text-[var(--band-secondary)] mt-0.5">{c.summary}</p>
                          <p className="text-[11px] text-[var(--band-muted)] mt-0.5">{c.basis}</p>
                        </div>
                      ))}
                  </div>
                </details>
              )}

            {sections.health && (
              <details
                id="section-health"
                className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-6"
              >
                <summary className="cursor-pointer font-medium text-base text-[var(--band-fg)] list-none flex items-center justify-between gap-4">
                  <span>
                    Data Health &amp; Cleaning Summary ({report.health.score}/100 · {report.health.label})
                  </span>
                  <span className="meta-key">Expand</span>
                </summary>
                <ul className="mt-4 pt-4 border-t border-[var(--line-hairline)] space-y-2 text-sm text-[var(--band-secondary)]">
                  {report.cleaningLog.length === 0 ? (
                    <li>No automatic cleaning adjustments were required.</li>
                  ) : (
                    report.cleaningLog.map((item) => (
                      <li key={item.id}>
                        <strong className="font-medium text-[var(--band-fg)]">{item.summary}:</strong>{' '}
                        {item.detail}
                      </li>
                    ))
                  )}
                </ul>
              </details>
            )}

            {sections.topProducts && report.topProducts && (
              <details
                id="section-top-products"
                className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-6"
              >
                <summary className="cursor-pointer font-medium text-base text-[var(--band-fg)] list-none flex items-center justify-between gap-4">
                  <span>
                    {report.topProducts.title} · {report.topProducts.items[0]?.name} leads at{' '}
                    {formatMeasure(report.topProducts.items[0]?.value ?? 0, {
                      isCurrency: report.topProducts.isCurrency,
                      compact: true,
                    })}
                  </span>
                  <span className="meta-key">Expand</span>
                </summary>
                <ol className="mt-4 pt-4 border-t border-[var(--line-hairline)] space-y-2 text-sm">
                  {report.topProducts.items.slice(0, 5).map((item, idx) => (
                    <li key={item.name} className="flex items-baseline justify-between gap-4">
                      <span className="text-[var(--band-fg)]">
                        <span className="meta-key mr-2 tabular-nums">{String(idx + 1).padStart(2, '0')}</span>
                        {item.name}
                      </span>
                      <span className="text-[var(--band-secondary)] tabular-nums shrink-0">
                        {formatMeasure(item.value, { isCurrency: report.topProducts!.isCurrency, compact: true })}
                        {' · '}
                        {item.sharePct}% of total
                      </span>
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </div>
        </section>
      )}

      <DownloadsSection
        report={report}
        bandClass="band-primary"
        sectionNumber="03"
        dashboardPrefs={prefs}
        onRequireSignIn={onRequireSignIn}
        onShareLink={onShareLink}
        exportsDisabledReason={exportsDisabledReason}
      />
      </GateWrap>
    </div>
  );
});

/* =========================================================================
 * COMPACT STYLE — Dense data-first spreadsheet view for Excel-type users
 * ========================================================================= */
export const CompactDashboardView = memo(function CompactDashboardView({
  report,
  prefs,
  overrides,
  onOverrideColumn,
  onResetOverrides,
  onRequireSignIn,
  onShareLink,
  guestScrollGate = false,
  onGuestGateSignIn,
  readOnly = false,
  exportsDisabledReason,
}: StyleViewCommonProps) {
  const { sections } = prefs;
  const [pageIndex, setPageIndex] = useState(0);
  const [editingCol, setEditingCol] = useState<string | null>(null);
  const leadInsight = report.insights[0] ?? null;

  useEffect(() => {
    setPageIndex(0);
  }, [report.id]);

  const totalRows = report.cleanedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / COMPACT_ROW_PAGE_SIZE));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);
  const pageStart = safePageIndex * COMPACT_ROW_PAGE_SIZE;
  const pageEnd = Math.min(totalRows, pageStart + COMPACT_ROW_PAGE_SIZE);
  const visibleRows = useMemo(
    () => report.cleanedRows.slice(pageStart, pageEnd),
    [report.cleanedRows, pageStart, pageEnd]
  );

  const renderCompactChartCard = (chart: ChartSpec) => {
                const isHeatmap = chart.kind === 'correlation_heatmap';
                const maxV = isHeatmap
                  ? 1
                  : Math.max(...chart.data.map((d) => Math.abs(d.value)), 1);
                return (
                  <div
                    key={chart.id}
                    data-chart-kind={chart.kind}
                    className="rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] overflow-hidden flex flex-col justify-between h-full"
                  >
                    <div>
                      <div className="px-3.5 py-2.5 bg-[var(--band-bg)] border-b border-[var(--line-hairline)] flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--band-fg)] truncate">
                            {chart.title}
                          </div>
                          <div className="text-[11px] text-[var(--band-muted)] truncate">
                            {chart.xLabel} / {chart.yLabel}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(exportsDisabledReason)}
                          onClick={async () => {
                            if (exportsDisabledReason) return;
                            if (onRequireSignIn) {
                              onRequireSignIn();
                              return;
                            }
                            const dark = document.documentElement.classList.contains('dark');
                            const { downloadChartAsPng } = await import('../engine/chartPngExporter');
                            await downloadChartAsPng(chart, {
                              dark,
                              takeaway: buildChartTakeaway(chart),
                            });
                          }}
                          aria-label={exportsDisabledReason ?? 'Download this chart as PNG'}
                          title={exportsDisabledReason ?? 'Download this chart as PNG'}
                          data-chart-png-btn={chart.id}
                          className="no-print shrink-0 w-7 h-7 rounded-full bg-[var(--band-alt)] border border-[var(--line-hairline)] text-[var(--band-secondary)] hover:bg-[var(--band-inv-bg)] hover:text-[var(--band-inv-fg)] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
                          </svg>
                        </button>
                      </div>
                      <table className="w-full text-left border-collapse text-xs">
                        <tbody>
                          {chart.data.slice(0, 8).map((pt, ptIdx) => {
                            const pct = Math.max(3, (Math.abs(pt.value) / maxV) * 100);
                            return (
                              <tr
                                key={`${pt.label}-${ptIdx}`}
                                className="border-b border-[var(--line-hairline)] last:border-b-0"
                              >
                                <td className="px-3.5 py-1.5 text-[var(--band-fg)] truncate max-w-[130px]">
                                  {pt.label}
                                </td>
                                <td className="px-2 py-1.5 w-20">
                                  <div className="h-1.5 w-full rounded-full bg-[var(--band-chart-track)] overflow-hidden">
                                    <div
                                      className="h-full rounded-full"
                                      style={{
                                        width: `${pct}%`,
                                        backgroundColor:
                                          isHeatmap && pt.value < 0
                                            ? 'var(--band-chart-secondary)'
                                            : 'var(--band-chart-primary)',
                                      }}
                                    />
                                  </div>
                                </td>
                                <td className="px-3.5 py-1.5 text-right tabular-nums text-[var(--band-fg)] whitespace-nowrap">
                                  {isHeatmap
                                    ? `${pt.value > 0 ? '+' : ''}${pt.value.toFixed(2)}`
                                    : formatMeasure(pt.value, {
                                        isCurrency: chart.isCurrencyY,
                                        isPercentage: chart.isPercentageY,
                                        compact: true,
                                      })}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="px-3.5 py-2 bg-[var(--band-bg)] border-t border-[var(--line-hairline)] text-[11px] text-[var(--band-muted)] truncate">
                      {buildChartTakeaway(chart)}
                    </div>
                  </div>
                );
  };

  const visibleCompactCharts = guestScrollGate ? report.charts.slice(2) : report.charts;
  const handleGateSignIn = (method: 'google' | 'email') => {
    if (onGuestGateSignIn) {
      onGuestGateSignIn(method);
    } else if (onRequireSignIn) {
      onRequireSignIn();
    }
  };

  const GateWrap = guestScrollGate ? GatedContentBlur : Fragment;

  return (
    <div data-dashboard-view="compact" className="band-primary">
      <section className="pb-12">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 space-y-5">
          {/* Dense Top KPI + Spec Strip */}
          <div className="rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] overflow-hidden">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[var(--line-hairline)]">
              <div className="p-3.5">
                <div className="text-[11px] text-[var(--band-muted)]">
                  {report.primaryMetric ? report.primaryMetric.label : 'Primary Measure'}
                </div>
                <div className="mt-1 text-lg font-medium text-[var(--band-fg)] tabular-nums truncate">
                  {report.primaryMetric ? report.primaryMetric.formattedValue : '—'}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-[var(--band-muted)]">Data Health</div>
                <div className="mt-1 text-lg font-medium text-[var(--band-fg)] tabular-nums">
                  {report.health.score}/100
                  <span className="text-xs font-normal text-[var(--band-muted)] ml-1.5">
                    {report.health.label}
                  </span>
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-[var(--band-muted)]">Clean Rows</div>
                <div className="mt-1 text-lg font-medium text-[var(--band-fg)] tabular-nums">
                  {formatIndianNumber(report.rowCountClean)}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-[var(--band-muted)]">Columns</div>
                <div className="mt-1 text-lg font-medium text-[var(--band-fg)] tabular-nums">
                  {report.columnCount}
                  <span className="text-xs font-normal text-[var(--band-muted)] ml-1">
                    ({report.skippedColumns.length} skipped)
                  </span>
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-[var(--band-muted)]">Completeness</div>
                <div className="mt-1 text-lg font-medium text-[var(--band-fg)] tabular-nums">
                  {report.health.completenessPct}%
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-[var(--band-muted)]">Period</div>
                <div className="mt-1 text-sm font-medium text-[var(--band-fg)] tabular-nums truncate">
                  {report.dateRangeLabel ?? report.industry}
                </div>
              </div>
            </div>
            {leadInsight && (
              <div className="px-4 py-2.5 bg-[var(--band-bg)] border-t border-[var(--line-hairline)] flex flex-wrap items-baseline justify-between gap-2 text-xs">
                <span className="text-[var(--band-fg)]">
                  <strong className="font-medium">Headline:</strong> {leadInsight.headline}
                </span>
                <span className="text-[var(--band-muted)]">{leadInsight.basis}</span>
              </div>
            )}
          </div>

          {/* Money Summary Compact Table */}
          {report.moneySummary.length > 1 && (
            <div className="rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--band-bg)] border-b border-[var(--line-hairline)] text-[var(--band-muted)]">
                    <th className="px-3.5 py-2 font-medium">Currency Column</th>
                    <th className="px-3.5 py-2 font-medium text-right">Total</th>
                    <th className="px-3.5 py-2 font-medium text-right">Average</th>
                    <th className="px-3.5 py-2 font-medium text-right">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {report.moneySummary.map((m) => (
                    <tr key={m.columnName} className="border-b border-[var(--line-hairline)] last:border-b-0">
                      <td className="px-3.5 py-2 font-medium text-[var(--band-fg)]">{m.label}</td>
                      <td className="px-3.5 py-2 text-right tabular-nums text-[var(--band-fg)]">
                        {m.formattedTotal}
                      </td>
                      <td className="px-3.5 py-2 text-right tabular-nums text-[var(--band-secondary)]">
                        {m.formattedMean}
                      </td>
                      <td className="px-3.5 py-2 text-right text-[var(--band-muted)]">
                        {m.isPrimary ? 'Primary' : 'Secondary'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Free first 2 compact charts when guest scroll gate is active */}
          {guestScrollGate && sections.charts && report.charts.length > 0 && (
            <div id="section-charts" className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {report.charts.slice(0, 2).map((chart) => renderCompactChartCard(chart))}
            </div>
          )}

          {/* In-flow Guest Scroll Gate Card (Compact style) */}
          {guestScrollGate && (
            <GuestScrollGateCard style="compact" inline onSignIn={handleGateSignIn} />
          )}

          <GateWrap>
          {/* 2-Column Dense Grid: Manager Questions + Key Insights */}
          {(sections.questions || sections.insights) && (
            <div
              className={`grid grid-cols-1 ${
                sections.questions && sections.insights ? 'lg:grid-cols-2' : ''
              } gap-4 items-start`}
            >
              {sections.questions && (
                <div
                  id="section-questions"
                  className="rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-[var(--band-bg)] border-b border-[var(--line-hairline)] flex items-center justify-between">
                    <h2 className="text-xs font-medium tracking-[0.04em] uppercase text-[var(--band-fg)]">
                      Manager Questions
                    </h2>
                    {report.periodComparison && (
                      <span className="text-xs font-medium tabular-nums text-[var(--band-secondary)]">
                        {report.periodComparison.latestPeriodLabel} vs {report.periodComparison.previousPeriodLabel}:{' '}
                        {report.periodComparison.changePct >= 0 ? '+' : ''}
                        {formatPercent(report.periodComparison.changePct)}
                      </span>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <tbody>
                        {report.managerQuestions.map((q) => (
                          <tr
                            key={q.id}
                            className="border-b border-[var(--line-hairline)] last:border-b-0"
                          >
                            <td className="px-3.5 py-2.5 align-top">
                              <div className="text-[11px] text-[var(--band-muted)]">{q.question}</div>
                              <div className="mt-0.5 text-[var(--band-fg)] leading-snug">{q.answer}</div>
                              <div className="mt-1 text-[11px] text-[var(--band-muted)]">{q.basis}</div>
                            </td>
                            <td className="px-3.5 py-2.5 align-top text-right font-medium text-[var(--band-fg)] tabular-nums whitespace-nowrap">
                              {q.highlightValue}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {sections.insights && (
                <div
                  id="section-insights"
                  className="rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-[var(--band-bg)] border-b border-[var(--line-hairline)] flex items-center justify-between">
                    <h2 className="text-xs font-medium tracking-[0.04em] uppercase text-[var(--band-fg)]">
                      Key Insights ({report.insights.length})
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <tbody>
                        {report.insights.map((ins) => (
                          <tr
                            key={ins.id}
                            className="border-b border-[var(--line-hairline)] last:border-b-0"
                          >
                            <td className="px-3.5 py-2.5 align-top whitespace-nowrap text-[11px] text-[var(--band-muted)]">
                              {ins.categoryLabel}
                            </td>
                            <td className="px-3.5 py-2.5 align-top">
                              <div className="font-medium text-[var(--band-fg)] leading-snug">
                                {ins.headline}
                              </div>
                              <div className="mt-0.5 text-[var(--band-secondary)] leading-snug">
                                {ins.explanation}
                              </div>
                              <div className="mt-1 text-[11px] text-[var(--band-muted)]">
                                {ins.basis}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Dense Chart Breakdown Tables (Numbers over decoration) */}
          {sections.charts && report.charts.length > 0 && (
            <div id={guestScrollGate ? undefined : 'section-charts'} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleCompactCharts.map((chart) => renderCompactChartCard(chart))}
            </div>
          )}

          {/* Dense Signals & Health Grid */}
          {(sections.alerts || sections.correlations || sections.health || (sections.topProducts && report.topProducts)) && (
            <div id="section-signals" className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              {sections.alerts && (
                <div className="rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-[var(--band-bg)] border-b border-[var(--line-hairline)] text-xs font-medium uppercase tracking-[0.04em]">
                    Anomaly Alerts ({report.anomalyAlerts.length})
                  </div>
                  <div className="divide-y divide-[var(--line-hairline)] text-xs">
                    {report.anomalyAlerts.length === 0 ? (
                      <p className="p-3.5 text-[var(--band-muted)]">No unusual extreme entries.</p>
                    ) : (
                      report.anomalyAlerts.map((a) => (
                        <div key={a.id} className="p-3.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-medium text-[var(--band-fg)]">{a.columnLabel}</span>
                            <span className="tabular-nums text-[var(--band-muted)]">
                              {formatIndianNumber(a.count)} alerts
                            </span>
                          </div>
                          <p className="mt-1 text-[var(--band-secondary)]">{a.summary}</p>
                          <p className="mt-1 text-[11px] text-[var(--band-muted)] tabular-nums">
                            Typical: {a.typicalRange} · Peak: {a.highestValue}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {sections.correlations && (
                <div className="rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-[var(--band-bg)] border-b border-[var(--line-hairline)] text-xs font-medium uppercase tracking-[0.04em]">
                    Correlations ({report.topCorrelations.length})
                  </div>
                  <div className="divide-y divide-[var(--line-hairline)] text-xs">
                    {report.topCorrelations.length === 0 ? (
                      <p className="p-3.5 text-[var(--band-muted)]">No strong linear pairs detected.</p>
                    ) : (
                      report.topCorrelations.map((c) => (
                        <div key={c.id} className="p-3.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-medium text-[var(--band-fg)]">
                              {c.colALabel} ↔ {c.colBLabel}
                            </span>
                            <span className="text-[var(--band-muted)] shrink-0">
                              {c.strengthLabel}
                            </span>
                          </div>
                          <p className="mt-1 text-[var(--band-secondary)]">{c.summary}</p>
                          <p className="mt-1 text-[11px] text-[var(--band-muted)]">{c.basis}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {sections.health && (
                <div
                  id="section-health"
                  className="rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 bg-[var(--band-bg)] border-b border-[var(--line-hairline)] flex items-center justify-between text-xs font-medium uppercase tracking-[0.04em]">
                    <span>Data Health &amp; Cleaning</span>
                    <span className="tabular-nums">{report.health.score}/100</span>
                  </div>
                  <div className="divide-y divide-[var(--line-hairline)] text-xs">
                    <div className="p-3.5 flex justify-between">
                      <span className="text-[var(--band-muted)]">Duplicates removed</span>
                      <span className="tabular-nums font-medium">
                        {formatIndianNumber(report.health.duplicateRowsRemoved)}
                      </span>
                    </div>
                    <div className="p-3.5 flex justify-between">
                      <span className="text-[var(--band-muted)]">Auto-fixed values</span>
                      <span className="tabular-nums font-medium">
                        {formatIndianNumber(report.health.brokenValuesFixed)}
                      </span>
                    </div>
                    {report.cleaningLog.slice(0, 5).map((item) => (
                      <div key={item.id} className="p-3.5">
                        <div className="font-medium text-[var(--band-fg)]">{item.summary}</div>
                        <div className="text-[11px] text-[var(--band-muted)] mt-0.5">{item.detail}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {sections.topProducts && report.topProducts && (
                <div
                  id="section-top-products"
                  className="rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 bg-[var(--band-bg)] border-b border-[var(--line-hairline)] flex items-center justify-between text-xs font-medium uppercase tracking-[0.04em]">
                    <span>{report.topProducts.title}</span>
                    <span className="tabular-nums">Top {report.topProducts.items.length}</span>
                  </div>
                  <div className="divide-y divide-[var(--line-hairline)] text-xs">
                    {report.topProducts.items.slice(0, 5).map((item, idx) => (
                      <div key={item.name} className="p-3.5 flex items-baseline justify-between gap-2">
                        <span className="font-medium text-[var(--band-fg)]">
                          <span className="text-[var(--band-muted)] tabular-nums mr-2">{idx + 1}.</span>
                          {item.name}
                        </span>
                        <span className="tabular-nums text-[var(--band-secondary)] shrink-0">
                          {formatMeasure(item.value, { isCurrency: report.topProducts!.isCurrency, compact: true })}
                          {' · '}
                          {item.sharePct}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Dense Spreadsheet Column Explorer & Data Preview */}
          {(sections.columnExplorer || sections.dataPreview) && (
            <div
              id="section-explorer"
              className="rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-[var(--band-bg)] border-b border-[var(--line-hairline)] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium uppercase tracking-[0.04em] text-[var(--band-fg)]">
                  {sections.columnExplorer && sections.dataPreview
                    ? `Spreadsheet View · ${report.columns.length} columns · ${formatIndianNumber(report.rowCountClean)} rows`
                    : sections.columnExplorer
                      ? `Column Explorer · ${report.columns.length} columns`
                      : `Data Preview · ${formatIndianNumber(report.rowCountClean)} rows`}
                </span>
                {Object.keys(overrides).length > 0 && (
                  <button
                    type="button"
                    onClick={onResetOverrides}
                    className="underline text-[var(--band-fg)] cursor-pointer"
                  >
                    Reset column overrides
                  </button>
                )}
              </div>

              <div className="w-full overflow-x-auto">
                <table className="w-max min-w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[var(--band-bg)] border-b border-[var(--line-hairline)]">
                      <th className="px-3 py-2 text-[var(--band-muted)] font-medium">#</th>
                      {report.columns.map((col) => (
                        <th key={col.name} className="px-3 py-2 align-top font-medium whitespace-nowrap">
                          <div className="text-[var(--band-fg)]">{col.name}</div>
                          {sections.columnExplorer && (
                            <div className="mt-1">
                              {readOnly ? (
                                <span className="text-[11px] font-normal text-[var(--band-muted)]">
                                  {col.skipped ? 'Skipped' : col.type} · {col.confidence}%
                                </span>
                              ) : editingCol === col.name ? (
                                <select
                                  aria-label={`Change column type for ${col.name}`}
                                  value={col.skipped ? 'SKIP' : col.type}
                                  autoFocus
                                  onBlur={() => setEditingCol(null)}
                                  onChange={(e) => {
                                    onOverrideColumn(
                                      col.name,
                                      e.target.value as ColumnType | 'SKIP'
                                    );
                                    setEditingCol(null);
                                  }}
                                  className="h-7 px-1.5 rounded bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)] text-[11px]"
                                >
                                  {ALL_COLUMN_TYPES.map((t) => (
                                    <option key={t} value={t}>
                                      {t}
                                    </option>
                                  ))}
                                  <option value="SKIP">Skip column</option>
                                </select>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setEditingCol(col.name)}
                                  className="text-[11px] font-normal text-[var(--band-muted)] hover:text-[var(--band-fg)] underline decoration-dotted cursor-pointer"
                                >
                                  {col.skipped ? 'Skipped' : col.type} · {col.confidence}%
                                </button>
                              )}
                            </div>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  {sections.dataPreview && (
                    <tbody>
                      {visibleRows.map((row, idx) => {
                        const absoluteRowNumber = pageStart + idx + 1;
                        return (
                          <tr
                            key={absoluteRowNumber}
                            className={`border-b border-[var(--line-hairline)] last:border-b-0 ${
                              idx % 2 === 0 ? 'bg-[var(--band-alt)]' : 'bg-[var(--band-bg)]'
                            }`}
                          >
                            <td className="px-3 py-1.5 text-[var(--band-muted)] tabular-nums">
                              {formatIndianNumber(absoluteRowNumber)}
                            </td>
                            {report.columns.map((col) => {
                              const val = row[col.name];
                              const isNum = typeof val === 'number';
                              return (
                                <td
                                  key={col.name}
                                  className={`px-3 py-1.5 whitespace-nowrap max-w-[180px] truncate ${
                                    isNum ? 'text-right tabular-nums' : ''
                                  } ${
                                    val === null || val === undefined
                                      ? 'text-[var(--band-muted)] italic'
                                      : 'text-[var(--band-fg)]'
                                  }`}
                                >
                                  {val === null || val === undefined ? 'blank' : String(val)}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  )}
                </table>
              </div>

              {sections.dataPreview && totalPages > 1 && (
                <div
                  data-testid="compact-preview-pagination"
                  className="px-4 py-2.5 bg-[var(--band-bg)] border-t border-[var(--line-hairline)] flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <span className="text-[var(--band-muted)] tabular-nums">
                    Rows {formatIndianNumber(pageStart + 1)}–{formatIndianNumber(pageEnd)} of{' '}
                    {formatIndianNumber(totalRows)} · Page {formatIndianNumber(safePageIndex + 1)}{' '}
                    of {formatIndianNumber(totalPages)}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setPageIndex(0)}
                      disabled={safePageIndex === 0}
                      className="text-[var(--band-secondary)] hover:text-[var(--band-fg)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      First
                    </button>
                    <button
                      type="button"
                      onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                      disabled={safePageIndex === 0}
                      className="underline font-medium text-[var(--band-fg)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      ← Prev
                    </button>
                    <button
                      type="button"
                      onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                      disabled={safePageIndex >= totalPages - 1}
                      className="underline font-medium text-[var(--band-fg)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      Next →
                    </button>
                    <button
                      type="button"
                      onClick={() => setPageIndex(totalPages - 1)}
                      disabled={safePageIndex >= totalPages - 1}
                      className="text-[var(--band-secondary)] hover:text-[var(--band-fg)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      Last
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          </GateWrap>
        </div>
      </section>

      <GateWrap>
      <DownloadsSection
        report={report}
        bandClass="band-primary"
        sectionNumber="04"
        dashboardPrefs={prefs}
        onRequireSignIn={onRequireSignIn}
        onShareLink={onShareLink}
        exportsDisabledReason={exportsDisabledReason}
      />
      </GateWrap>
    </div>
  );
});

/* =========================================================================
 * PRESENT STYLE — Full-screen dark slide deck with arrow & keyboard nav
 * ========================================================================= */
interface PresentSlide {
  id: string;
  kicker: string;
  title: string;
  gated?: boolean;
  render: () => React.ReactNode;
}

interface PresentDashboardViewProps {
  report: AnalysisReport;
  prefs: DashboardPreferences;
  onChangeStyle: (style: DashboardStyle) => void;
  onToggleSection: (key: DashboardSectionKey) => void;
  onResetSections: () => void;
  onExitPresent: () => void;
  onRequireSignIn?: () => void;
  onShareLink?: () => void;
  guestScrollGate?: boolean;
  onGuestGateSignIn?: (method: 'google' | 'email') => void;
  exportsDisabledReason?: string;
  isActive?: boolean;
}

export const PresentDashboardView = memo(function PresentDashboardView({
  report,
  prefs,
  onChangeStyle,
  onToggleSection,
  onResetSections,
  onExitPresent,
  onRequireSignIn,
  onShareLink,
  guestScrollGate = false,
  onGuestGateSignIn,
  exportsDisabledReason,
  isActive = true,
}: PresentDashboardViewProps) {
  const { sections } = prefs;
  const [slideIdx, setSlideIdx] = useState(0);

  const handleGateSignIn = (method: 'google' | 'email') => {
    if (onGuestGateSignIn) {
      onGuestGateSignIn(method);
    } else if (onRequireSignIn) {
      onRequireSignIn();
    }
  };

  const slides: PresentSlide[] = useMemo(() => {
    const list: PresentSlide[] = [];
    const leadInsight = report.insights[0] ?? null;

    // Slide 1: Overview, KPIs & Headline Finding (always shown)
    list.push({
      id: 'overview',
      kicker: `01 · Executive Overview · ${report.industry}`,
      title: report.fileName,
      render: () => (
        <div className="space-y-8 md:space-y-10">
          {report.detailSampling && (
            <div
              role="status"
              className="rounded-[14px] bg-[#181820] border border-[#F7F3EA]/20 px-5 py-3 text-xs sm:text-sm text-[#F7F3EA]/90 tabular-nums"
            >
              {formatMobileSamplingNotice(
                report.detailSampling.totalRows,
                report.detailSampling.sampledRows
              )}
            </div>
          )}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            <div className="rounded-[20px] bg-[#181820] border border-[#F7F3EA]/14 p-5 sm:p-7">
              <div className="meta-key text-[#9E9990]">
                {report.primaryMetric ? report.primaryMetric.label : 'Primary Measure'}
              </div>
              <div className="mt-3 text-2xl sm:text-4xl xl:text-5xl font-light text-[#F7F3EA] tabular-nums">
                {report.primaryMetric ? report.primaryMetric.formattedValue : '—'}
              </div>
              <div className="mt-2 text-xs text-[#A4A096] tabular-nums">
                {report.primaryMetric?.formattedExactValue &&
                report.primaryMetric.formattedExactValue !== report.primaryMetric.formattedValue
                  ? `Exact ${report.primaryMetric.formattedExactValue} · ${report.primaryMetric.sublabel}`
                  : (report.primaryMetric?.sublabel ?? 'Parsed measure')}
              </div>
            </div>

            <div className="rounded-[20px] bg-[#181820] border border-[#F7F3EA]/14 p-5 sm:p-7">
              <div className="meta-key text-[#9E9990]">Data Health Score</div>
              <div className="mt-3 text-2xl sm:text-4xl xl:text-5xl font-light text-[#F7F3EA] tabular-nums">
                {report.health.score}
                <span className="text-lg text-[#9E9990] ml-1">/100</span>
              </div>
              <div className="mt-2 text-xs text-[#A4A096]">
                {report.health.label} · {report.health.completenessPct}% complete
              </div>
            </div>

            <div className="rounded-[20px] bg-[#181820] border border-[#F7F3EA]/14 p-5 sm:p-7">
              <div className="meta-key text-[#9E9990]">Clean Rows</div>
              <div className="mt-3 text-2xl sm:text-4xl xl:text-5xl font-light text-[#F7F3EA] tabular-nums">
                {formatIndianNumber(report.rowCountClean)}
              </div>
              <div className="mt-2 text-xs text-[#A4A096]">
                {report.columnCount} columns · {report.charts.length} visuals
              </div>
            </div>

            <div className="rounded-[20px] bg-[#181820] border border-[#F7F3EA]/14 p-5 sm:p-7">
              <div className="meta-key text-[#9E9990]">Coverage</div>
              <div className="mt-3 text-xl sm:text-2xl font-light text-[#F7F3EA] leading-snug">
                {report.dateRangeLabel ?? report.industry}
              </div>
              <div className="mt-2 text-xs text-[#A4A096]">{report.fileFormat} file</div>
            </div>
          </div>

          {leadInsight && (
            <div className="rounded-[24px] bg-[#15151C] border border-[#F7F3EA]/16 p-6 sm:p-10 xl:p-12">
              <div className="meta-key text-[#9E9990]">
                Headline Finding · {leadInsight.categoryLabel}
              </div>
              <p className="mt-4 font-serif-display text-2xl sm:text-4xl xl:text-5xl text-[#F7F3EA] leading-[1.14]">
                {leadInsight.headline}
              </p>
              <p className="mt-4 text-base sm:text-xl text-[#C5C0B5] leading-relaxed max-w-[52rem]">
                {leadInsight.explanation}
              </p>
              <p className="mt-6 pt-4 border-t border-[#F7F3EA]/12 text-xs text-[#9E9990]">
                {leadInsight.basis}
              </p>
            </div>
          )}
        </div>
      ),
    });

    // When guest scroll gate is active, place the first 2 chart slides right after Overview (free)
    if (guestScrollGate && sections.charts && report.charts.length > 0) {
      report.charts.slice(0, 2).forEach((chart: ChartSpec, idx: number) => {
        list.push({
          id: `chart-${chart.id}`,
          kicker: `Visual ${idx + 1} of ${report.charts.length}`,
          title: chart.title,
          gated: false,
          render: () => (
            <div className="band-contrast max-w-[960px] mx-auto">
              <InteractiveChartCard
                chart={chart}
                index={idx}
                large
                takeaway={buildChartTakeaway(chart)}
                onRequireSignIn={onRequireSignIn}
                exportsDisabledReason={exportsDisabledReason}
              />
            </div>
          ),
        });
      });
    }

    // Slide 2: Manager Questions
    if (sections.questions && report.managerQuestions.length > 0) {
      list.push({
        id: 'questions',
        kicker: 'Manager Questions',
        title: 'Key Answers for Leadership',
        gated: guestScrollGate,
        render: () => (
          <div className="space-y-6">
            {report.periodComparison && (
              <div className="rounded-[20px] bg-[#181820] border border-[#F7F3EA]/14 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="meta-key text-[#9E9990]">
                    Period Comparison · {report.periodComparison.latestPeriodLabel} vs{' '}
                    {report.periodComparison.previousPeriodLabel}
                  </div>
                  <p className="mt-2 font-serif-display text-xl sm:text-2xl text-[#F7F3EA]">
                    {report.periodComparison.summarySentence}
                  </p>
                </div>
                <div className="rounded-full bg-[#F7F3EA] text-[#111114] px-5 py-2.5 text-lg font-medium tabular-nums shrink-0 self-start sm:self-center">
                  {report.periodComparison.changePct >= 0 ? '+' : ''}
                  {formatPercent(report.periodComparison.changePct)}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {report.managerQuestions.map((q) => (
                <div
                  key={q.id}
                  className="rounded-[20px] bg-[#181820] border border-[#F7F3EA]/14 p-6 sm:p-8 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <span className="meta-key text-[#9E9990]">{q.question}</span>
                      <span className="font-serif-display text-2xl sm:text-3xl text-[#F7F3EA] tabular-nums shrink-0">
                        {q.highlightValue}
                      </span>
                    </div>
                    <p className="mt-4 text-lg sm:text-xl text-[#EAE6DC] leading-relaxed">
                      {q.answer}
                    </p>
                  </div>
                  <p className="mt-5 pt-3 border-t border-[#F7F3EA]/12 text-xs text-[#9E9990]">
                    {q.basis}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ),
      });
    }

    // Slide 3: Key Insights
    if (sections.insights && report.insights.length > 0) {
      list.push({
        id: 'insights',
        kicker: 'Key Insights',
        title: 'What Stood Out in the Numbers',
        gated: guestScrollGate,
        render: () => (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {report.insights.slice(0, 4).map((ins, idx) => (
              <div
                key={ins.id}
                className="rounded-[20px] bg-[#181820] border border-[#F7F3EA]/14 p-6 sm:p-8 flex flex-col justify-between"
              >
                <div>
                  <div className="meta-key text-[#9E9990]">
                    0{idx + 1} · {ins.categoryLabel}
                  </div>
                  <h3 className="mt-3 font-serif-display text-2xl sm:text-3xl text-[#F7F3EA] leading-tight">
                    {ins.headline}
                  </h3>
                  <p className="mt-3 text-base sm:text-lg text-[#C5C0B5] leading-relaxed">
                    {ins.explanation}
                  </p>
                </div>
                <p className="mt-5 pt-3 border-t border-[#F7F3EA]/12 text-xs text-[#9E9990]">
                  {ins.basis}
                </p>
              </div>
            ))}
          </div>
        ),
      });
    }

    // Slide 4: Top Products ranking
    if (sections.topProducts && report.topProducts) {
      const ranking = report.topProducts;
      list.push({
        id: 'top-products',
        kicker: ranking.title,
        title: `Ranked by ${ranking.metricLabel} — Highest First`,
        gated: guestScrollGate,
        render: () => (
          <div className="space-y-3 sm:space-y-4 max-w-[960px] mx-auto">
            {ranking.items.slice(0, 8).map((item, idx) => (
              <div
                key={item.name}
                className="rounded-[18px] bg-[#181820] border border-[#F7F3EA]/14 px-5 py-4 sm:px-7 sm:py-5 flex flex-wrap items-baseline gap-x-4 gap-y-1"
              >
                <span className="meta-key text-[#9E9990] w-8 shrink-0 tabular-nums">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="text-lg sm:text-xl font-light text-[#F7F3EA] min-w-0 flex-1">
                  {item.name}
                </span>
                <span className="text-lg sm:text-xl text-[#F7F3EA] tabular-nums shrink-0">
                  {formatMeasure(item.value, { isCurrency: ranking.isCurrency, compact: true })}
                </span>
                <span className="meta-key text-[#9E9990] shrink-0 tabular-nums">
                  {item.sharePct}% of total
                </span>
              </div>
            ))}
            <p className="pt-2 text-xs text-[#9E9990]">
              {ranking.title} total{' '}
              {formatMeasure(ranking.total, { isCurrency: ranking.isCurrency, compact: true })}
              {' · '}Based on {formatIndianNumber(report.rowCountClean)} {report.entityNoun}
              {report.dateRangeLabel ? `, ${report.dateRangeLabel}` : ''}
            </p>
          </div>
        ),
      });
    }

    // Slide 5: Alerts & Correlations
    if (
      (sections.alerts && report.anomalyAlerts.length > 0) ||
      (sections.correlations && report.topCorrelations.length > 0)
    ) {
      list.push({
        id: 'signals',
        kicker: 'Signals',
        title: 'Alerts & Key Relationships',
        gated: guestScrollGate,
        render: () => (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {sections.alerts && report.anomalyAlerts.length > 0 && (
              <div className="space-y-4">
                <p className="meta-key text-[#9E9990]">Items Needing Attention</p>
                {report.anomalyAlerts.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-[20px] bg-[#181820] border border-[#F7F3EA]/14 p-6"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="font-serif-display text-2xl text-[#F7F3EA]">
                        {a.columnLabel}
                      </h3>
                      <span className="text-xs font-medium text-[#FCA5A5] tabular-nums">
                        {formatIndianNumber(a.count)} alerts
                      </span>
                    </div>
                    <p className="mt-3 text-base text-[#C5C0B5]">{a.summary}</p>
                    <p className="mt-3 text-xs text-[#9E9990] tabular-nums">
                      Typical: {a.typicalRange} · Peak: {a.highestValue}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {sections.correlations && report.topCorrelations.length > 0 && (
              <div className="space-y-4">
                <p className="meta-key text-[#9E9990]">How Numbers Move Together</p>
                {report.topCorrelations.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-[20px] bg-[#181820] border border-[#F7F3EA]/14 p-6"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-xl text-[#F7F3EA]">
                        {c.colALabel} ↔ {c.colBLabel}
                      </h3>
                      <span className="text-xs text-[#A4A096]">{c.strengthLabel}</span>
                    </div>
                    <p className="mt-3 text-base text-[#C5C0B5]">{c.summary}</p>
                    <p className="mt-3 text-xs text-[#9E9990]">{c.basis}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ),
      });
    }

    // Chart Slides (1 large visual per slide for projector legibility)
    if (sections.charts && report.charts.length > 0) {
      const remainingCharts = guestScrollGate ? report.charts.slice(2) : report.charts;
      const chartOffset = guestScrollGate ? 2 : 0;
      remainingCharts.forEach((chart: ChartSpec, relIdx: number) => {
        const idx = relIdx + chartOffset;
        list.push({
          id: `chart-${chart.id}`,
          kicker: `Visual ${idx + 1} of ${report.charts.length}`,
          title: chart.title,
          gated: guestScrollGate,
          render: () => (
            <div className="band-contrast max-w-[960px] mx-auto">
              <InteractiveChartCard
                chart={chart}
                index={idx}
                large
                takeaway={buildChartTakeaway(chart)}
                onRequireSignIn={onRequireSignIn}
                exportsDisabledReason={exportsDisabledReason}
              />
            </div>
          ),
        });
      });
    }

    // Final Slide: Data Health & Cleaning Summary
    if (sections.health) {
      list.push({
        id: 'health',
        kicker: 'Data Health & Cleaning',
        title: `Data Health Score: ${report.health.score}/100 (${report.health.label})`,
        gated: guestScrollGate,
        render: () => (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 rounded-[20px] bg-[#181820] border border-[#F7F3EA]/14 p-7 sm:p-9 space-y-5">
              <div className="font-serif-display text-6xl sm:text-7xl text-[#F7F3EA] tabular-nums leading-none">
                {report.health.score}
                <span className="font-sans text-xl text-[#9E9990] ml-1">/100</span>
              </div>
              <p className="text-base text-[#C5C0B5]">
                {report.health.completenessPct}% non-blank cells ·{' '}
                {formatIndianNumber(report.health.duplicateRowsRemoved)} duplicates removed ·{' '}
                {formatIndianNumber(report.health.brokenValuesFixed)} values auto-fixed.
              </p>
            </div>
            <div className="lg:col-span-7 rounded-[20px] bg-[#181820] border border-[#F7F3EA]/14 p-7 sm:p-9">
              <p className="meta-key text-[#9E9990] mb-4">Quality Checks &amp; Cleaning Actions</p>
              <ul className="space-y-3 text-base text-[#EAE6DC]">
                {report.health.issues.map((issue, idx) => (
                  <li key={idx} className="pb-3 border-b border-[#F7F3EA]/12 last:border-b-0 last:pb-0">
                    <div className="font-medium">{issue.title}</div>
                    <div className="text-sm text-[#B8B3A8] mt-0.5">{issue.detail}</div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ),
      });
    }

    return list;
  }, [report, sections, onRequireSignIn, exportsDisabledReason, guestScrollGate]);

  const clampedIdx = Math.min(slideIdx, Math.max(0, slides.length - 1));
  const activeSlide = slides[clampedIdx] ?? slides[0];

  useEffect(() => {
    if (slideIdx >= slides.length && slides.length > 0) {
      setSlideIdx(slides.length - 1);
    }
  }, [slides.length, slideIdx]);

  useEffect(() => {
    if (!isActive) return;
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        setSlideIdx((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setSlideIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onExitPresent();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isActive, slides.length, onExitPresent]);

  const presentOverlay = (
    <div
      data-dashboard-view="present"
      role="region"
      aria-label="Presentation mode"
      className="no-print fixed inset-0 z-50 bg-[#0D0D12] text-[#F7F3EA] flex flex-col overflow-hidden"
    >
        {/* Top Presentation Bar */}
        <div className="shrink-0 border-b border-[#F7F3EA]/12 px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-3">
            <span className="text-sm font-medium tracking-[-0.02em] text-[#F7F3EA] whitespace-nowrap">
              autoanalyst
            </span>
            <span aria-hidden="true" className="text-[#F7F3EA]/30">
              /
            </span>
            <span className="text-xs text-[#B8B3A8] truncate max-w-[160px] sm:max-w-[260px]">
              {report.fileName}
            </span>
            <span className="hidden lg:inline text-xs text-[#9E9990] tabular-nums whitespace-nowrap">
              · Health {report.health.score}/100
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <DashboardToolbar
              prefs={prefs}
              onChangeStyle={onChangeStyle}
              onToggleSection={onToggleSection}
              onResetSections={onResetSections}
              darkSurface
            />
            <button
              type="button"
              disabled={Boolean(exportsDisabledReason)}
              title={exportsDisabledReason}
              onClick={async () => {
                if (exportsDisabledReason) return;
                if (onRequireSignIn) {
                  onRequireSignIn();
                  return;
                }
                const { downloadHtmlReport } = await import('../engine/htmlExporter');
                downloadHtmlReport(report, prefs);
              }}
              className="hidden sm:inline-flex items-center h-11 px-4 rounded-full bg-[#1A1A22] border border-[#F7F3EA]/16 text-xs text-[#F7F3EA] hover:bg-[#24242E] whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Export HTML
            </button>
            {onShareLink && (
              <button
                type="button"
                data-testid="present-share-link-btn"
                onClick={onShareLink}
                className="hidden sm:inline-flex items-center h-11 px-4 rounded-full bg-[#1A1A22] border border-[#F7F3EA]/16 text-xs text-[#F7F3EA] hover:bg-[#24242E] whitespace-nowrap cursor-pointer"
              >
                Share link
              </button>
            )}
            <button
              type="button"
              onClick={onExitPresent}
              aria-label="Exit presentation mode"
              className="min-h-[44px] h-11 px-4 rounded-full bg-[#F7F3EA] text-[#111114] text-xs font-medium hover:opacity-90 whitespace-nowrap cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>

        {/* Slide Stage */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-8 lg:px-14 py-8 sm:py-12">
          <div className="max-w-[1160px] mx-auto">
            {activeSlide && (
              <div key={activeSlide.id} className="animate-route-enter">
                <p className="meta-key text-[#9E9990]">{activeSlide.kicker}</p>
                <h2 className="mt-2 sm:mt-3 font-serif-display text-3xl sm:text-5xl text-[#F7F3EA] leading-[1.1] break-words">
                  {activeSlide.title}
                </h2>
                <div className="mt-7 sm:mt-10">
                  {activeSlide.gated ? (
                    <div className="space-y-8">
                      <GuestScrollGateCard style="present" inline onSignIn={handleGateSignIn} />
                      <GatedContentBlur darkSurface>{activeSlide.render()}</GatedContentBlur>
                    </div>
                  ) : (
                    activeSlide.render()
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Arrow Navigation Bar */}
        <div className="shrink-0 border-t border-[#F7F3EA]/12 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-3 bg-[#0D0D12]">
          <button
            type="button"
            onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
            disabled={clampedIdx === 0}
            className="min-h-[44px] px-4 sm:px-5 rounded-full bg-[#1A1A22] border border-[#F7F3EA]/16 text-xs sm:text-sm font-medium text-[#F7F3EA] hover:bg-[#24242E] disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
          >
            ← Previous
          </button>

          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs sm:text-sm text-[#C5C0B5] tabular-nums whitespace-nowrap">
              Slide {clampedIdx + 1} / {slides.length}
            </span>
            <div className="hidden md:flex items-center gap-1.5">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`Go to slide ${idx + 1}: ${s.title}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === clampedIdx ? 'w-7 bg-[#F7F3EA]' : 'w-2 bg-[#F7F3EA]/30 hover:bg-[#F7F3EA]/55'
                  }`}
                />
              ))}
            </div>
            <span className="hidden lg:inline text-xs text-[#8E8A82] whitespace-nowrap">
              Use ← → keys · Esc to exit
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
            disabled={clampedIdx >= slides.length - 1}
            className="min-h-[44px] px-4 sm:px-5 rounded-full bg-[#F7F3EA] text-[#111114] text-xs sm:text-sm font-medium hover:opacity-90 disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
          >
            Next →
          </button>
      </div>
    </div>
  );

  if (!isActive) {
    return null;
  }

  return (
    <div>
      {/* Interactive Full-Screen Dark Presentation Deck portaled above fixed site header */}
      {typeof document !== 'undefined' ? createPortal(presentOverlay, document.body) : presentOverlay}

      {/* Print-friendly stacked slides for Print / Save PDF */}
      <div className="hidden print:block p-6 space-y-10">
        {slides.map((slide) => (
          <section key={slide.id} className="break-after-page">
            <p className="text-xs uppercase tracking-widest text-neutral-500">{slide.kicker}</p>
            <h2 className="mt-1 text-2xl font-serif-display">{slide.title}</h2>
            <div className="mt-4">{slide.render()}</div>
          </section>
        ))}
      </div>
    </div>
  );
});
