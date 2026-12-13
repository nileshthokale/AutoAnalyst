import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SECTION_VISIBILITY,
  getSeriousAnomalyAlerts,
  loadDashboardPreferences,
  saveDashboardPreferences,
  selectExecutiveCharts,
  shouldRequireSignInForShare,
} from '../engine/dashboardPrefs';
import type {
  DashboardPreferences,
  DashboardSectionKey,
  DashboardStyle,
} from '../engine/dashboardPrefs';
import { formatIndianNumber } from '../engine/formatters';
import { formatHistoryDate } from '../engine/historyStore';
import type { AnalysisReport, ColumnType } from '../engine/types';
import { formatMobileSamplingNotice } from '../engine/uploadLimits';
import { AnimatedNumber } from './AnimatedNumber';
import { DashboardToolbar } from './DashboardToolbar';
import { DownloadsSection } from './DownloadsSection';
import { GatedContentBlur, GuestScrollGateCard } from './GuestScrollGateCard';
import { HealthScoreSection } from './HealthScoreSection';
import { TopProductsSection } from './TopProductsSection';
import { InteractiveChartsSection } from './InteractiveChartsSection';
import { KeyInsightsSection } from './KeyInsightsSection';
import { ManagerQuestionsSection } from './ManagerQuestionsSection';
import { HeroBlock, HeroLines, ScrollReveal } from './MotionPrimitives';
import { ShareReportModal } from './ShareReportModal';
import type { ShareModalState } from './ShareReportModal';
import { SignalsSection } from './SignalsSection';

const ColumnExplorerSection = lazy(() =>
  import('./ColumnExplorerSection').then((m) => ({ default: m.ColumnExplorerSection }))
);
const VisualDashboardView = lazy(() =>
  import('./DashboardStyleViews').then((m) => ({ default: m.VisualDashboardView }))
);
const CompactDashboardView = lazy(() =>
  import('./DashboardStyleViews').then((m) => ({ default: m.CompactDashboardView }))
);
const PresentDashboardView = lazy(() =>
  import('./DashboardStyleViews').then((m) => ({ default: m.PresentDashboardView }))
);

let prefetchedStyleChunks = false;
function prefetchDashboardStyleChunks() {
  if (prefetchedStyleChunks) return;
  prefetchedStyleChunks = true;
  void import('./ColumnExplorerSection');
  void import('./DashboardStyleViews');
}

function DashboardSectionFallback() {
  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-14">
      <div className="h-32 rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] flex items-center justify-center">
        <span className="meta-key">Loading view…</span>
      </div>
    </div>
  );
}

export interface HistoryViewMeta {
  id: string;
  savedAt: string;
  summaryOnly: boolean;
}

interface ReportViewProps {
  report: AnalysisReport;
  overrides: Record<string, ColumnType | 'SKIP'>;
  onOverrideColumn: (colName: string, newType: ColumnType | 'SKIP') => void;
  onResetOverrides: () => void;
  onAnalyseNewFile: () => void;
  isGuestMode?: boolean;
  onGuestSignIn?: () => void;
  onGuestGateSignIn?: (method: 'google' | 'email') => void;
  onGuestExportAttempt?: () => void;
  historyMeta?: HistoryViewMeta | null;
  onOpenHistory?: () => void;
  isActive?: boolean;
}

export const ReportView = memo(function ReportView({
  report,
  overrides,
  onOverrideColumn,
  onResetOverrides,
  onAnalyseNewFile,
  isGuestMode = false,
  onGuestSignIn,
  onGuestGateSignIn,
  onGuestExportAttempt,
  historyMeta = null,
  onOpenHistory,
  isActive = true,
}: ReportViewProps) {
  const [prefs, setPrefs] = useState<DashboardPreferences>(() => loadDashboardPreferences());
  const lastNonPresentStyleRef = useRef<DashboardStyle>(
    prefs.style === 'present' ? 'executive' : prefs.style
  );
  const [shareModalState, setShareModalState] = useState<ShareModalState>({ status: 'closed' });
  const [shareCopiedToast, setShareCopiedToast] = useState<string | null>(null);
  const shareToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (shareToastTimerRef.current !== null) {
        window.clearTimeout(shareToastTimerRef.current);
      }
    };
  }, []);

  const updatePrefs = useCallback(
    (updater: (prev: DashboardPreferences) => DashboardPreferences) => {
      setPrefs((prev) => {
        const next = updater(prev);
        saveDashboardPreferences(next);
        return next;
      });
    },
    []
  );

  const handleChangeStyle = useCallback(
    (nextStyle: DashboardStyle) => {
      if (nextStyle !== 'present') {
        lastNonPresentStyleRef.current = nextStyle;
      }
      updatePrefs((prev) => ({ ...prev, style: nextStyle }));
    },
    [updatePrefs]
  );

  const handleToggleSection = useCallback(
    (key: DashboardSectionKey) => {
      updatePrefs((prev) => ({
        ...prev,
        sections: {
          ...prev.sections,
          [key]: !prev.sections[key],
        },
      }));
    },
    [updatePrefs]
  );

  const handleResetSections = useCallback(() => {
    updatePrefs((prev) => ({
      ...prev,
      sections: { ...DEFAULT_SECTION_VISIBILITY },
    }));
  }, [updatePrefs]);

  const handleExitPresent = useCallback(() => {
    const target = lastNonPresentStyleRef.current || 'executive';
    updatePrefs((prev) => ({ ...prev, style: target }));
  }, [updatePrefs]);

  const fileNameNode = useMemo(
    () =>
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
    [report.fileName]
  );

  const leadInsight = report.insights[0] ?? null;
  const fallbackHeadline = report.managerQuestions[0]?.answer ?? null;
  const seriousAlerts = useMemo(() => getSeriousAnomalyAlerts(report), [report]);
  const executiveCharts = useMemo(() => selectExecutiveCharts(report.charts), [report.charts]);
  const { style, sections } = prefs;

  const metadataRows = useMemo(
    () => [
      { key: 'File', value: `${report.fileName} (${report.fileFormat})` },
      {
        key: 'Rows',
        value: report.detailSampling
          ? `${formatIndianNumber(report.rowCountClean)} total (${formatIndianNumber(report.detailSampling.sampledRows)} sampled on mobile for detail)`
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
    ],
    [report]
  );

  const isSampleGuestGateActive = Boolean(isGuestMode && report.fileFormat === 'Sample');
  const handleGateSignIn = (method: 'google' | 'email') => {
    if (onGuestGateSignIn) {
      onGuestGateSignIn(method);
    } else if (onGuestSignIn) {
      onGuestSignIn();
    }
  };

  // Dynamic jump pills for Analyst style (only shows visible sections)
  const analystSectionPills = useMemo(
    () =>
      [
        sections.questions
          ? { href: isSampleGuestGateActive ? '#guest-scroll-gate' : '#section-questions', label: '01 Questions' }
          : null,
        sections.insights
          ? { href: isSampleGuestGateActive ? '#guest-scroll-gate' : '#section-insights', label: '02 Insights' }
          : null,
        sections.alerts || sections.correlations
          ? { href: isSampleGuestGateActive ? '#guest-scroll-gate' : '#section-signals', label: '03 Signals' }
          : null,
        sections.charts ? { href: '#section-charts', label: '04 Charts' } : null,
        sections.topProducts && report.topProducts
          ? { href: isSampleGuestGateActive ? '#guest-scroll-gate' : '#section-top-products', label: '05 Top Products' }
          : null,
        sections.health
          ? { href: isSampleGuestGateActive ? '#guest-scroll-gate' : '#section-health', label: '06 Health' }
          : null,
        sections.columnExplorer || sections.dataPreview
          ? { href: isSampleGuestGateActive ? '#guest-scroll-gate' : '#section-explorer', label: '07 Columns' }
          : null,
        { href: isSampleGuestGateActive ? '#guest-scroll-gate' : '#section-downloads', label: '08 Exports' },
      ].filter((p): p is { href: string; label: string } => p !== null),
    [sections, isSampleGuestGateActive, report.topProducts]
  );

  const guestGate = isGuestMode ? onGuestExportAttempt : undefined;
  const isHistoryReadOnly = Boolean(historyMeta);
  const exportsDisabledReason = historyMeta?.summaryOnly
    ? 'Re-upload the file to export again'
    : undefined;

  const handleShareLinkClick = useCallback(async () => {
    if (shouldRequireSignInForShare(isGuestMode, report.fileFormat) && onGuestExportAttempt) {
      onGuestExportAttempt();
      return;
    }
    setShareModalState({ status: 'preparing' });
    const { encodeSharedReport } = await import('../engine/shareCodec');
    const encoded = await encodeSharedReport(report);
    if (encoded.ok) {
      setShareModalState({
        status: 'ready',
        url: encoded.url,
        length: encoded.length,
        fileName: report.fileName,
      });
    } else {
      setShareModalState({
        status: 'too-large',
        message: encoded.message,
        length: encoded.length,
      });
    }
  }, [isGuestMode, onGuestExportAttempt, report]);

  const handleConfirmCopyShareLink = useCallback(
    async (url: string) => {
      let copied = false;
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(url);
          copied = true;
        }
      } catch {
        copied = false;
      }

      if (!copied && typeof document !== 'undefined') {
        try {
          const ta = document.createElement('textarea');
          ta.value = url;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          copied = document.execCommand('copy');
          document.body.removeChild(ta);
        } catch {
          copied = false;
        }
      }

      if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
        const isMobile =
          window.matchMedia('(max-width: 820px)').matches ||
          window.matchMedia('(pointer: coarse)').matches;
        if (isMobile && typeof navigator.share === 'function') {
          try {
            await navigator.share({
              title: `${report.fileName} — AutoAnalyst Report`,
              url,
            });
          } catch {
            // Native share sheet dismissed or unavailable — clipboard copy still applies
          }
        }
      }

      setShareModalState({ status: 'closed' });
      setShareCopiedToast(
        copied
          ? 'Read-only link copied to your clipboard.'
          : 'Share link ready — copy from your share sheet or browser.'
      );
      if (shareToastTimerRef.current !== null) {
        window.clearTimeout(shareToastTimerRef.current);
      }
      shareToastTimerRef.current = window.setTimeout(() => {
        setShareCopiedToast(null);
      }, 4500);
    },
    [report.fileName]
  );

  const handleFallbackHtmlDownload = useCallback(async () => {
    if (isGuestMode && onGuestExportAttempt) {
      onGuestExportAttempt();
      return;
    }
    const { downloadHtmlReport } = await import('../engine/htmlExporter');
    downloadHtmlReport(report, prefs);
  }, [isGuestMode, onGuestExportAttempt, report, prefs]);

  const freeExecutiveCharts = executiveCharts.slice(0, 2);
  const freeExecutiveChartIds = new Set(freeExecutiveCharts.map((c) => c.id));
  const remainingExecutiveCharts = report.charts.filter((c) => !freeExecutiveChartIds.has(c.id));
  const freeAnalystCharts = report.charts.slice(0, 2);
  const remainingAnalystCharts = report.charts.slice(2);

  // Full-screen dark presentation mode
  if (style === 'present') {
    return (
      <main>
        <Suspense fallback={<DashboardSectionFallback />}>
          <PresentDashboardView
            report={report}
            prefs={prefs}
            onChangeStyle={handleChangeStyle}
            onToggleSection={handleToggleSection}
            onResetSections={handleResetSections}
            onExitPresent={handleExitPresent}
            onRequireSignIn={guestGate}
            onShareLink={handleShareLinkClick}
            guestScrollGate={isSampleGuestGateActive}
            onGuestGateSignIn={handleGateSignIn}
            exportsDisabledReason={exportsDisabledReason}
            isActive={isActive}
          />
        </Suspense>
        <ShareReportModal
          state={shareModalState}
          onClose={() => setShareModalState({ status: 'closed' })}
          onConfirmCopy={handleConfirmCopyShareLink}
          onDownloadHtml={exportsDisabledReason ? undefined : handleFallbackHtmlDownload}
        />
      </main>
    );
  }

  return (
    <main data-dashboard-style={style}>
      {/* Shared Dashboard Header + Style Switcher + Customise Panel */}
      <section className="band-primary pt-24 md:pt-32 xl:pt-36 pb-8 md:pb-10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          {/* Slim Guest Sample-Mode Banner (Live site guests only) */}
          {isGuestMode && (
            <div
              role="status"
              data-testid="guest-sample-banner"
              className="no-print mb-4 rounded-[14px] sm:rounded-full bg-[var(--band-alt)] border border-[var(--line-hairline)] px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-xs sm:text-sm text-[var(--band-fg)]">
                Sample mode — sign in to analyse your own data
              </p>
              <button
                type="button"
                onClick={onGuestSignIn}
                className="h-9 px-4 rounded-full btn-invert-solid text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in
              </button>
            </div>
          )}

          {/* Slim Saved-History Banner when reopened from device History */}
          {historyMeta && (
            <div
              role="status"
              data-testid="history-reopen-banner"
              className="no-print mb-6 rounded-[14px] sm:rounded-full bg-[var(--band-alt)] border border-[var(--line-hairline)] px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-xs sm:text-sm text-[var(--band-fg)]">
                Reopened from device History ({formatHistoryDate(historyMeta.savedAt)})
                {historyMeta.summaryOnly
                  ? ' · Summary only — Re-upload the file to export again'
                  : ''}
              </p>
              {onOpenHistory && (
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="h-9 px-4 rounded-full btn-invert-subtle text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Back to History
                </button>
              )}
            </div>
          )}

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
              delay={0.16}
              y={14}
              className="no-print flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 shrink-0"
            >
              <a
                href={isSampleGuestGateActive ? '#guest-scroll-gate' : '#section-downloads'}
                className="w-full sm:w-auto h-12 px-6 rounded-full btn-invert-solid text-sm sm:text-xs font-medium tracking-[0.03em] inline-flex items-center justify-center whitespace-nowrap"
              >
                Open in Power BI / Export ↓
              </a>
              <button
                type="button"
                data-testid="share-link-btn"
                onClick={handleShareLinkClick}
                className="w-full sm:w-auto h-12 px-6 rounded-full btn-invert-subtle text-sm sm:text-xs font-medium tracking-[0.03em] inline-flex items-center justify-center whitespace-nowrap cursor-pointer"
              >
                Share link
              </button>
              <button
                type="button"
                onClick={isGuestMode && onGuestExportAttempt ? onGuestExportAttempt : onAnalyseNewFile}
                className="w-full sm:w-auto h-12 px-6 rounded-full btn-invert-subtle text-sm sm:text-xs tracking-[0.03em] inline-flex items-center justify-center whitespace-nowrap cursor-pointer"
              >
                Analyse another file
              </button>
            </HeroBlock>
          </div>

          {/* Always-visible Dashboard Style Switcher + Customise Gear Button */}
          <HeroBlock delay={0.2} y={12} className="relative z-[70] mt-7 sm:mt-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <DashboardToolbar
                prefs={prefs}
                onChangeStyle={handleChangeStyle}
                onToggleSection={handleToggleSection}
                onResetSections={handleResetSections}
                onPrefetchStyleViews={prefetchDashboardStyleChunks}
              />
              <span className="hidden lg:inline text-xs text-[var(--band-muted)] tabular-nums">
                Health {report.health.score}/100 · {formatIndianNumber(report.rowCountClean)} clean{' '}
                {report.entityNoun}
              </span>
            </div>
          </HeroBlock>

          {/* Two-layer notice — shown ONLY on mobile when >30,000 rows use a spread sample for detail */}
          {report.detailSampling && (
            <div
              role="status"
              data-testid="mobile-sampling-notice"
              className="mt-6 rounded-[16px] aurora-panel border border-[var(--line-hairline)] px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2"
            >
              <p className="text-sm sm:text-base tabular-nums text-[#111114] dark:text-[#F7F3EA]">
                {formatMobileSamplingNotice(
                  report.detailSampling.totalRows,
                  report.detailSampling.sampledRows
                )}
              </p>
              <span className="meta-key text-[#111114]/70 dark:text-[#F7F3EA]/70 shrink-0">
                Full-file headline totals
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Instant Style Body (pure CSS opacity+transform entrance, no exit stall) */}
      <div key={style} className="animate-route-enter">
          {/* ================= EXECUTIVE STYLE (DEFAULT) ================= */}
          {style === 'executive' && (
            <div data-dashboard-view="executive">
              <section className="band-primary pb-14 md:pb-20 xl:pb-24">
                <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 space-y-6">
                  {/* Smart Touch (a): Serious anomaly red-flag attention strip at very top (hidden above gate for sample guests) */}
                  {!isSampleGuestGateActive && seriousAlerts.length > 0 && sections.alerts && (
                    <div
                      role="status"
                      data-testid="executive-attention-strip"
                      className="rounded-[16px] bg-red-50 dark:bg-red-950/45 border border-red-200 dark:border-red-800/70 px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-red-600 text-white text-xs font-semibold shrink-0 mt-0.5 sm:mt-0"
                        >
                          !
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm sm:text-base font-medium text-red-900 dark:text-red-100 tabular-nums">
                            {seriousAlerts.length}{' '}
                            {seriousAlerts.length === 1 ? 'thing needs' : 'things need'} attention
                          </p>
                          <p className="text-xs sm:text-sm text-red-800/85 dark:text-red-200/85 truncate">
                            Unusual extreme entries spotted in{' '}
                            {seriousAlerts.map((a) => a.columnLabel).join(', ')}.
                          </p>
                        </div>
                      </div>
                      <a
                        href="#section-signals"
                        className="no-print text-xs font-medium text-red-900 dark:text-red-100 underline underline-offset-4 whitespace-nowrap shrink-0 self-start sm:self-center"
                      >
                        Review alerts ↓
                      </a>
                    </div>
                  )}

                  {/* Huge KPI Numbers First */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div
                      data-testid="primary-metric-card"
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
                        {report.charts.length} visuals · {seriousAlerts.length} alerts
                      </div>
                    </div>
                  </div>

                  {/* Headline Finding (Executive essential — always stays visible) */}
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
                </div>
              </section>

              {isSampleGuestGateActive ? (
                <>
                  {/* Free above the gate: First 2 charts */}
                  {sections.charts && freeExecutiveCharts.length > 0 && (
                    <InteractiveChartsSection
                      report={report}
                      bandClass="band-contrast"
                      sectionNumber="01"
                      chartsOverride={freeExecutiveCharts}
                      title="Key Visuals"
                      subtitle="The two highest-priority charts chosen for quick decision-making."
                      onRequireSignIn={guestGate}
                      exportsDisabledReason={exportsDisabledReason}
                    />
                  )}

                  {/* Exact cutoff: In-flow Guest Scroll Gate Card */}
                  <GuestScrollGateCard
                    style="executive"
                    bandClass="band-primary"
                    onSignIn={handleGateSignIn}
                  />

                  {/* Blurred, non-interactive remaining content */}
                  <GatedContentBlur>
                    {sections.charts && remainingExecutiveCharts.length > 0 && (
                      <InteractiveChartsSection
                        report={report}
                        bandClass="band-contrast"
                        sectionNumber="02"
                        sectionId="section-charts-locked"
                        chartsOverride={remainingExecutiveCharts}
                        title="More Automatic Charts"
                        subtitle="Additional distributions, category breakdowns, and relationships detected in this file."
                        onRequireSignIn={guestGate}
                        exportsDisabledReason={exportsDisabledReason}
                      />
                    )}

                    {sections.insights && (
                      <KeyInsightsSection
                        report={report}
                        bandClass="band-primary"
                        sectionNumber="03"
                        maxItems={3}
                        title="Top 3 Insights"
                        subtitle="The three highest-impact findings from your file, in plain language."
                      />
                    )}

                    {sections.questions && (
                      <ManagerQuestionsSection
                        report={report}
                        bandClass="band-contrast"
                        sectionNumber="04"
                      />
                    )}

                    {sections.alerts && seriousAlerts.length > 0 && (
                      <SignalsSection
                        report={report}
                        bandClass="band-primary"
                        sectionNumber="05"
                        showAlerts
                        showCorrelations={false}
                      />
                    )}

                    <DownloadsSection
                      report={report}
                      bandClass="band-primary"
                      sectionNumber="06"
                      dashboardPrefs={prefs}
                      onRequireSignIn={guestGate}
                      onShareLink={handleShareLinkClick}
                      exportsDisabledReason={exportsDisabledReason}
                    />
                  </GatedContentBlur>
                </>
              ) : (
                <>
              {/* Top 3 Insights Only */}
              {sections.insights && (
                <KeyInsightsSection
                  report={report}
                  bandClass="band-contrast"
                  sectionNumber="01"
                  maxItems={3}
                  title="Top 3 Insights"
                  subtitle="The three highest-impact findings from your file, in plain language."
                />
              )}

              {/* Manager Questions */}
              {sections.questions && (
                <ManagerQuestionsSection
                  report={report}
                  bandClass="band-primary"
                  sectionNumber="02"
                />
              )}

              {/* Serious Anomaly Alerts (only if any exist) */}
              {sections.alerts && seriousAlerts.length > 0 && (
                <SignalsSection
                  report={report}
                  bandClass="band-contrast"
                  sectionNumber="03"
                  showAlerts
                  showCorrelations={false}
                />
              )}

              {/* Just the 2 Most Important Charts */}
              {sections.charts && executiveCharts.length > 0 && (
                <InteractiveChartsSection
                  report={report}
                  bandClass="band-primary"
                  sectionNumber="04"
                  chartsOverride={executiveCharts}
                  title="Key Visuals"
                  subtitle="The two highest-priority charts chosen for quick decision-making."
                  onRequireSignIn={guestGate}
                  exportsDisabledReason={exportsDisabledReason}
                />
              )}

              {/* Top Products ranking */}
              {sections.topProducts && report.topProducts && (
                <TopProductsSection
                  report={report}
                  bandClass="band-contrast"
                  sectionNumber="05"
                />
              )}

              <DownloadsSection
                report={report}
                bandClass="band-primary"
                sectionNumber="06"
                dashboardPrefs={prefs}
                onRequireSignIn={guestGate}
                onShareLink={handleShareLinkClick}
                exportsDisabledReason={exportsDisabledReason}
              />
                </>
              )}
            </div>
          )}

          {/* ================= ANALYST STYLE (FULL DETAILED) ================= */}
          {style === 'analyst' && (
            <div data-dashboard-view="analyst">
              <section className="band-primary pb-14 md:pb-20 xl:pb-28">
                <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
                  {/* Pill Section Navigation */}
                  <nav
                    aria-label="Dashboard sections"
                    className="no-print flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0"
                  >
                    {analystSectionPills.map((pill) => (
                      <a
                        key={pill.href}
                        href={pill.href}
                        className="min-h-[44px] xl:min-h-0 xl:h-9 px-4 rounded-full bg-[var(--band-alt)] border border-[var(--line-hairline)] hover:bg-[var(--band-inv-bg)] hover:text-[var(--band-inv-fg)] hover:border-[var(--band-inv-bg)] text-xs tracking-[0.03em] text-[var(--band-secondary)] inline-flex items-center shrink-0 transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] whitespace-nowrap"
                      >
                        {pill.label}
                      </a>
                    ))}
                  </nav>

                  {/* Editorial Headline Insight in Cream Serif + Case-Study Hairline Metadata Table */}
                  <div className="mt-8 sm:mt-10 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
                    {(leadInsight || fallbackHeadline) && (
                      <div className="lg:col-span-7 atmospheric-panel rounded-[24px] p-6 md:p-8 xl:p-12 flex flex-col justify-between">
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
                      </div>
                    )}

                    {/* Case-study hairline metadata table */}
                    <div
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
                    </div>
                  </div>

                  {/* Top KPI Row */}
                  <div className="mt-5 sm:mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-4 md:p-5 xl:p-7 flex flex-col justify-between min-w-0">
                      <div className="meta-key">Clean Rows</div>
                      <div className="mt-3 sm:mt-4 text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-light tracking-[-0.03em] text-[var(--band-fg)] leading-none tabular-nums">
                        <AnimatedNumber
                          value={report.rowCountClean}
                          formatter={(v) => formatIndianNumber(Math.round(v))}
                        />
                      </div>
                      <div className="mt-3 sm:mt-4 text-xs text-[var(--band-secondary)] tabular-nums">
                        {report.detailSampling
                          ? `Totals from all ${formatIndianNumber(report.detailSampling.totalRows)} rows`
                          : report.rowCountRaw !== report.rowCountClean
                            ? `From ${formatIndianNumber(report.rowCountRaw)} raw rows`
                            : `All ${formatIndianNumber(report.rowCountClean)} ${report.entityNoun} clean`}
                      </div>
                    </div>

                    <div className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-4 md:p-5 xl:p-7 flex flex-col justify-between min-w-0">
                      <div className="meta-key">Columns</div>
                      <div className="mt-3 sm:mt-4 text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-light tracking-[-0.03em] text-[var(--band-fg)] leading-none tabular-nums">
                        <AnimatedNumber value={report.columnCount} />
                      </div>
                      <div className="mt-3 sm:mt-4 text-xs text-[var(--band-secondary)] tabular-nums">
                        {report.charts.length} charts · {report.skippedColumns.length} skipped
                      </div>
                    </div>

                    <div className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-4 md:p-5 xl:p-7 flex flex-col justify-between min-w-0">
                      <div className="meta-key">Data Health Score</div>
                      <div className="mt-3 sm:mt-4 text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-light tracking-[-0.03em] text-[var(--band-fg)] leading-none tabular-nums">
                        <AnimatedNumber value={report.health.score} />
                        <span className="text-sm sm:text-lg text-[var(--band-muted)] ml-1">/100</span>
                      </div>
                      <div className="mt-3 sm:mt-4 text-xs text-[var(--band-secondary)]">
                        {report.health.label} · {report.health.completenessPct}% complete
                      </div>
                    </div>

                    <div
                      data-testid="primary-metric-card"
                      className="rounded-[16px] aurora-panel border border-[var(--line-hairline)] p-4 md:p-5 xl:p-7 flex flex-col justify-between min-w-0"
                    >
                      <div className="meta-key text-[#111114]/65 dark:text-[#F7F3EA]/70">
                        {report.primaryMetric ? report.primaryMetric.label : 'Primary Measure'}
                      </div>
                      <div
                        title={report.primaryMetric?.formattedExactValue}
                        className="mt-3 sm:mt-4 text-xl md:text-2xl lg:text-3xl xl:text-4xl font-light tracking-[-0.03em] text-[#111114] dark:text-[#F7F3EA] leading-tight sm:leading-none tabular-nums break-words"
                      >
                        {report.primaryMetric ? report.primaryMetric.formattedValue : '—'}
                      </div>
                      <div className="mt-3 sm:mt-4 text-xs text-[#111114]/70 dark:text-[#F7F3EA]/75 tabular-nums">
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
                  </div>

                  {/* Money Summary */}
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
                          Totals across {formatIndianNumber(report.rowCountClean)} clean{' '}
                          {report.entityNoun}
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
              </section>

              {isSampleGuestGateActive ? (
                <>
                  {/* Free above the gate: First 2 charts */}
                  {sections.charts && freeAnalystCharts.length > 0 && (
                    <InteractiveChartsSection
                      report={report}
                      bandClass="band-contrast"
                      sectionNumber="01"
                      chartsOverride={freeAnalystCharts}
                      onRequireSignIn={guestGate}
                      exportsDisabledReason={exportsDisabledReason}
                    />
                  )}

                  {/* Exact cutoff: In-flow Guest Scroll Gate Card */}
                  <GuestScrollGateCard
                    style="analyst"
                    bandClass="band-primary"
                    onSignIn={handleGateSignIn}
                  />

                  {/* Blurred, non-interactive deeper analysis */}
                  <GatedContentBlur>
                    {sections.charts && remainingAnalystCharts.length > 0 && (
                      <InteractiveChartsSection
                        report={report}
                        bandClass="band-contrast"
                        sectionNumber="02"
                        sectionId="section-charts-locked"
                        chartsOverride={remainingAnalystCharts}
                        title="More Automatic Charts"
                        subtitle="Remaining distributions, correlations, and category comparisons."
                        onRequireSignIn={guestGate}
                        exportsDisabledReason={exportsDisabledReason}
                      />
                    )}

                    {sections.questions && (
                      <ManagerQuestionsSection
                        report={report}
                        bandClass="band-primary"
                        sectionNumber="03"
                      />
                    )}

                    {sections.insights && (
                      <KeyInsightsSection
                        report={report}
                        bandClass="band-contrast"
                        sectionNumber="04"
                      />
                    )}

                    {(sections.alerts || sections.correlations) && (
                      <SignalsSection
                        report={report}
                        bandClass="band-primary"
                        sectionNumber="05"
                        showAlerts={sections.alerts}
                        showCorrelations={sections.correlations}
                      />
                    )}

                    {sections.health && (
                      <HealthScoreSection
                        report={report}
                        bandClass="band-contrast"
                        sectionNumber="06"
                      />
                    )}

                    {(sections.columnExplorer || sections.dataPreview) && (
                      <Suspense fallback={<DashboardSectionFallback />}>
                        <ColumnExplorerSection
                          report={report}
                          overrides={overrides}
                          onOverrideColumn={onOverrideColumn}
                          onResetOverrides={onResetOverrides}
                          bandClass="band-primary"
                          sectionNumber="07"
                          showColumnExplorer={sections.columnExplorer}
                          showDataPreview={sections.dataPreview}
                          readOnly={isHistoryReadOnly}
                          summaryOnly={Boolean(historyMeta?.summaryOnly)}
                        />
                      </Suspense>
                    )}

                    <DownloadsSection
                      report={report}
                      bandClass="band-primary"
                      sectionNumber="08"
                      dashboardPrefs={prefs}
                      onRequireSignIn={guestGate}
                      onShareLink={handleShareLinkClick}
                      exportsDisabledReason={exportsDisabledReason}
                    />
                  </GatedContentBlur>
                </>
              ) : (
                <>
              {sections.questions && (
                <ManagerQuestionsSection report={report} bandClass="band-contrast" sectionNumber="01" />
              )}

              {sections.insights && (
                <KeyInsightsSection report={report} bandClass="band-primary" sectionNumber="02" />
              )}

              {(sections.alerts || sections.correlations) && (
                <SignalsSection
                  report={report}
                  bandClass="band-contrast"
                  sectionNumber="03"
                  showAlerts={sections.alerts}
                  showCorrelations={sections.correlations}
                />
              )}

              {sections.charts && (
                <InteractiveChartsSection
                  report={report}
                  bandClass="band-primary"
                  sectionNumber="04"
                  onRequireSignIn={guestGate}
                  exportsDisabledReason={exportsDisabledReason}
                />
              )}

              {sections.topProducts && report.topProducts && (
                <TopProductsSection report={report} bandClass="band-contrast" sectionNumber="05" />
              )}

              {sections.health && (
                <HealthScoreSection report={report} bandClass="band-contrast" sectionNumber="06" />
              )}

              {(sections.columnExplorer || sections.dataPreview) && (
                <Suspense fallback={<DashboardSectionFallback />}>
                  <ColumnExplorerSection
                    report={report}
                    overrides={overrides}
                    onOverrideColumn={onOverrideColumn}
                    onResetOverrides={onResetOverrides}
                    bandClass="band-primary"
                    sectionNumber="07"
                    showColumnExplorer={sections.columnExplorer}
                    showDataPreview={sections.dataPreview}
                    readOnly={isHistoryReadOnly}
                    summaryOnly={Boolean(historyMeta?.summaryOnly)}
                  />
                </Suspense>
              )}

              <DownloadsSection
                report={report}
                bandClass="band-primary"
                sectionNumber="08"
                dashboardPrefs={prefs}
                onRequireSignIn={guestGate}
                onShareLink={handleShareLinkClick}
                exportsDisabledReason={exportsDisabledReason}
              />
                </>
              )}
            </div>
          )}

          {/* ================= VISUAL STYLE ================= */}
          {style === 'visual' && (
            <Suspense fallback={<DashboardSectionFallback />}>
              <VisualDashboardView
                report={report}
                prefs={prefs}
                overrides={overrides}
                onOverrideColumn={onOverrideColumn}
                onResetOverrides={onResetOverrides}
                onRequireSignIn={guestGate}
                onShareLink={handleShareLinkClick}
                guestScrollGate={isSampleGuestGateActive}
                onGuestGateSignIn={handleGateSignIn}
                readOnly={isHistoryReadOnly}
                exportsDisabledReason={exportsDisabledReason}
              />
            </Suspense>
          )}

          {/* ================= COMPACT STYLE ================= */}
          {style === 'compact' && (
            <Suspense fallback={<DashboardSectionFallback />}>
              <CompactDashboardView
                report={report}
                prefs={prefs}
                overrides={overrides}
                onOverrideColumn={onOverrideColumn}
                onResetOverrides={onResetOverrides}
                onRequireSignIn={guestGate}
                onShareLink={handleShareLinkClick}
                guestScrollGate={isSampleGuestGateActive}
                onGuestGateSignIn={handleGateSignIn}
                readOnly={isHistoryReadOnly}
                exportsDisabledReason={exportsDisabledReason}
              />
            </Suspense>
          )}
      </div>

      <ShareReportModal
        state={shareModalState}
        onClose={() => setShareModalState({ status: 'closed' })}
        onConfirmCopy={handleConfirmCopyShareLink}
        onDownloadHtml={exportsDisabledReason ? undefined : handleFallbackHtmlDownload}
      />

      {shareCopiedToast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="share-copied-toast"
          className="no-print fixed bottom-4 inset-x-4 sm:inset-x-auto sm:bottom-6 sm:right-6 z-50 sm:max-w-sm rounded-[18px] atmospheric-panel p-5 sm:p-6 flex items-start justify-between gap-4 sm:gap-5 shadow-2xl animate-toast-in"
        >
          <div className="min-w-0 flex-1">
            <p className="meta-key text-[#9E9990]">Link Copied</p>
            <p className="text-base text-[#F7F3EA] mt-1">{shareCopiedToast}</p>
          </div>
          <button
            type="button"
            onClick={() => setShareCopiedToast(null)}
            aria-label="Dismiss notification"
            className="min-h-[44px] xl:min-h-0 text-xs px-3.5 xl:px-2.5 py-2 xl:py-1 rounded-full bg-white/10 text-[#F7F3EA] hover:bg-white/20 transition-colors shrink-0 cursor-pointer"
          >
            Close
          </button>
        </div>
      )}
    </main>
  );
});
