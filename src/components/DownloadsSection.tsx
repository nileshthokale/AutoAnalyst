import { memo, useEffect, useRef, useState } from 'react';
import type { DashboardPreferences } from '../engine/dashboardPrefs';
import { formatIndianNumber } from '../engine/formatters';
import type { AnalysisReport } from '../engine/types';
import { formatMobileSamplingNotice } from '../engine/uploadLimits';
import { ScrollReveal } from './MotionPrimitives';

interface DownloadsSectionProps {
  report: AnalysisReport;
  bandClass?: 'band-primary' | 'band-contrast';
  sectionNumber?: string;
  dashboardPrefs?: DashboardPreferences;
  onRequireSignIn?: () => void;
  onShareLink?: () => void;
  exportsDisabledReason?: string;
}

type DownloadAction = 'csv' | 'html' | 'pdf' | 'zip' | 'powerbi';

export const DownloadsSection = memo(function DownloadsSection({
  report,
  bandClass = 'band-primary',
  sectionNumber = '07',
  dashboardPrefs,
  onRequireSignIn,
  onShareLink,
  exportsDisabledReason,
}: DownloadsSectionProps) {
  const isDisabled = Boolean(exportsDisabledReason);
  const [isZipping, setIsZipping] = useState(false);
  const [completedAction, setCompletedAction] = useState<DownloadAction | null>(null);
  const [toast, setToast] = useState<{ title: string; detail: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const btnTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (btnTimerRef.current !== null) window.clearTimeout(btnTimerRef.current);
    };
  }, []);

  const showFeedback = (action: DownloadAction, title: string, detail: string) => {
    setCompletedAction(action);
    setToast({ title, detail });

    if (btnTimerRef.current !== null) window.clearTimeout(btnTimerRef.current);
    btnTimerRef.current = window.setTimeout(() => {
      setCompletedAction(null);
    }, 2600);

    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 5000);
  };

  const handlePowerBi = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (isDisabled) {
      e.preventDefault();
      return;
    }
    if (onRequireSignIn) {
      e.preventDefault();
      onRequireSignIn();
      return;
    }
    const { downloadCleanedExcel } = await import('../engine/excelExporter');
    const filename = downloadCleanedExcel(report);
    showFeedback(
      'powerbi',
      'Cleaned Excel (.xlsx) downloaded — opening Power BI',
      `${filename} — in Power BI choose Get Data and select it.`
    );
  };

  const handleCsv = async () => {
    if (isDisabled) return;
    if (onRequireSignIn) {
      onRequireSignIn();
      return;
    }
    const { downloadCleanedCsv } = await import('../engine/htmlExporter');
    const filename = downloadCleanedCsv(report);
    showFeedback('csv', 'Cleaned CSV download started', filename);
  };

  const handleHtml = async () => {
    if (isDisabled) return;
    if (onRequireSignIn) {
      onRequireSignIn();
      return;
    }
    const { downloadHtmlReport } = await import('../engine/htmlExporter');
    const filename = downloadHtmlReport(report, dashboardPrefs);
    const styleName = dashboardPrefs
      ? `${dashboardPrefs.style.charAt(0).toUpperCase()}${dashboardPrefs.style.slice(1)} HTML report`
      : 'HTML report';
    showFeedback('html', `${styleName} download started`, filename);
  };

  const handlePrint = () => {
    if (isDisabled) return;
    if (onRequireSignIn) {
      onRequireSignIn();
      return;
    }
    showFeedback('pdf', 'Print dialog opened', 'Choose "Save as PDF" to save this dashboard view.');
    window.print();
  };

  const handleBundle = async () => {
    if (isDisabled) return;
    if (onRequireSignIn) {
      onRequireSignIn();
      return;
    }
    setIsZipping(true);
    try {
      const { downloadAllBundle } = await import('../engine/zipExporter');
      const filename = await downloadAllBundle(report);
      showFeedback(
        'zip',
        'Complete bundle (.zip) download started',
        `${filename} — includes Cleaned CSV, HTML Report & Summary`
      );
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <section
      id="section-downloads"
      aria-labelledby="heading-downloads"
      className={`no-print ${bandClass} pt-14 md:pt-16 xl:pt-20 pb-16 md:pb-24 xl:pb-36 scroll-mt-20`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <ScrollReveal>
          <p className="meta-key mb-4">{sectionNumber} · Download Centre &amp; Power BI</p>
          <h2 id="heading-downloads" className="type-section max-w-[48rem]">
            Open in Power BI or Download Your Files
          </h2>
          <p className="mt-4 sm:mt-5 type-body text-[var(--band-secondary)] max-w-[44rem]">
            Take your cleaned data straight into Power BI, or download share-ready CSV, HTML, PDF,
            and ZIP files.
          </p>
        </ScrollReveal>

        {report.detailSampling && !exportsDisabledReason && (
          <div
            role="status"
            data-testid="mobile-export-sampling-note"
            className="mt-6 rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] px-5 py-4 text-sm text-[var(--band-fg)]"
          >
            <p className="font-medium tabular-nums">
              {formatMobileSamplingNotice(
                report.detailSampling.totalRows,
                report.detailSampling.sampledRows
              )}
            </p>
            <p className="mt-1 text-xs text-[var(--band-secondary)]">
              Cleaned CSV and Excel exports on mobile contain the{' '}
              {formatIndianNumber(report.detailSampling.sampledRows)} sampled detail rows. Open on a
              computer to export all {formatIndianNumber(report.detailSampling.totalRows)} rows.
            </p>
          </div>
        )}

        {exportsDisabledReason && (
          <div
            role="status"
            data-testid="exports-disabled-note"
            className="mt-6 rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] px-5 py-4 text-sm text-[var(--band-fg)]"
          >
            <p className="font-medium">{exportsDisabledReason}</p>
            <p className="mt-1 text-xs text-[var(--band-secondary)]">
              This large dataset was saved in browser history as summary only (without the full
              cleaned rows) to stay within device storage limits.
            </p>
          </div>
        )}

        {/* Dedicated Power BI Block inside Rounded 24px Aurora Visual Panel */}
        <ScrollReveal
          delay={0.06}
          className="mt-8 sm:mt-12 rounded-[24px] aurora-panel border border-[var(--line-hairline)] p-6 md:p-10 xl:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-6 sm:gap-8"
        >
          <div className="max-w-[40rem]">
            <p className="meta-key text-[#111114]/65 dark:text-[#F7F3EA]/70">Power BI Ready</p>
            <h3 className="mt-3 font-serif-display text-2xl sm:text-4xl text-[#111114] dark:text-[#F7F3EA]">
              Continue in Microsoft Power BI
            </h3>
            <p className="mt-3 text-[15px] sm:text-base text-[#111114]/75 dark:text-[#F7F3EA]/80">
              Your cleaned file downloads — in Power BI choose Get Data and select it.
            </p>
          </div>

          <div className="w-full sm:w-auto shrink-0">
            {isDisabled ? (
              <button
                type="button"
                disabled
                title={exportsDisabledReason}
                className="w-full sm:w-auto min-h-[56px] sm:h-14 py-3 sm:py-0 px-6 sm:px-8 rounded-full nav-pill-solid text-sm font-medium inline-flex items-center justify-between gap-4 sm:gap-5 sm:whitespace-nowrap opacity-45 cursor-not-allowed"
              >
                <span>Open in Power BI</span>
                <span aria-hidden="true" className="text-xs opacity-80 shrink-0">
                  ↗
                </span>
              </button>
            ) : (
              <a
                href="https://app.powerbi.com"
                target="_blank"
                rel="noopener noreferrer"
                onClick={handlePowerBi}
                className="w-full sm:w-auto min-h-[56px] sm:h-14 py-3 sm:py-0 px-6 sm:px-8 rounded-full nav-pill-solid text-sm font-medium inline-flex items-center justify-between gap-4 sm:gap-5 sm:whitespace-nowrap cursor-pointer"
              >
                <span>
                  {completedAction === 'powerbi'
                    ? 'Excel Downloaded · Opening Power BI'
                    : 'Open in Power BI'}
                </span>
                <span aria-hidden="true" className="text-xs opacity-80 shrink-0">
                  ↗
                </span>
              </a>
            )}
            <p className="mt-3 text-xs text-[#111114]/65 dark:text-[#F7F3EA]/65 max-w-[22rem]">
              {isDisabled
                ? exportsDisabledReason
                : 'Downloads your cleaned Excel (.xlsx) and opens Power BI in a new tab.'}
            </p>
          </div>
        </ScrollReveal>

        {/* Existing Download Centre Buttons (CSV, HTML, PDF, ZIP, Share Link) */}
        <div
          className={`mt-5 sm:mt-6 grid grid-cols-1 sm:grid-cols-2 ${
            onShareLink ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
          } gap-3 sm:gap-4`}
        >
          <ScrollReveal delay={0.04}>
            <button
              type="button"
              onClick={handleCsv}
              disabled={isDisabled}
              title={exportsDisabledReason}
              className="w-full h-16 px-6 lg:px-4 xl:px-6 rounded-[14px] btn-invert-subtle disabled:opacity-45 disabled:cursor-not-allowed text-base lg:text-sm xl:text-base flex items-center justify-between whitespace-nowrap cursor-pointer"
            >
              <span>{completedAction === 'csv' ? 'CSV Downloaded' : 'Cleaned CSV'}</span>
              <span aria-hidden="true" className="text-xs opacity-70">
                {completedAction === 'csv' ? 'Done' : '↓'}
              </span>
            </button>
          </ScrollReveal>

          <ScrollReveal delay={0.09}>
            <button
              type="button"
              onClick={handleHtml}
              disabled={isDisabled}
              title={exportsDisabledReason}
              className="w-full h-16 px-6 lg:px-4 xl:px-6 rounded-[14px] btn-invert-subtle disabled:opacity-45 disabled:cursor-not-allowed text-base lg:text-sm xl:text-base flex items-center justify-between whitespace-nowrap cursor-pointer"
            >
              <span>{completedAction === 'html' ? 'HTML Downloaded' : 'HTML Report'}</span>
              <span aria-hidden="true" className="text-xs opacity-70">
                {completedAction === 'html' ? 'Done' : '↓'}
              </span>
            </button>
          </ScrollReveal>

          <ScrollReveal delay={0.14}>
            <button
              type="button"
              onClick={handlePrint}
              disabled={isDisabled}
              title={exportsDisabledReason}
              className="w-full h-16 px-6 lg:px-4 xl:px-6 rounded-[14px] btn-invert-subtle disabled:opacity-45 disabled:cursor-not-allowed text-base lg:text-sm xl:text-base flex items-center justify-between whitespace-nowrap cursor-pointer"
            >
              <span>{completedAction === 'pdf' ? 'Print Opened' : 'Print / Save PDF'}</span>
              <span aria-hidden="true" className="text-xs opacity-70">
                {completedAction === 'pdf' ? 'Done' : '↗'}
              </span>
            </button>
          </ScrollReveal>

          <ScrollReveal delay={0.19}>
            <button
              type="button"
              onClick={handleBundle}
              disabled={isZipping || isDisabled}
              title={exportsDisabledReason}
              className="w-full h-16 px-6 lg:px-4 xl:px-6 rounded-[14px] btn-invert-solid disabled:opacity-45 disabled:cursor-not-allowed text-base lg:text-sm xl:text-base flex items-center justify-between whitespace-nowrap cursor-pointer"
            >
              <span>
                {isZipping
                  ? 'Packaging...'
                  : completedAction === 'zip'
                    ? 'Bundle Downloaded'
                    : 'Download All (.zip)'}
              </span>
              <span aria-hidden="true" className="text-xs opacity-80">
                {completedAction === 'zip' ? 'Done' : '↓'}
              </span>
            </button>
          </ScrollReveal>

          {onShareLink && (
            <ScrollReveal delay={0.23}>
              <button
                type="button"
                data-testid="downloads-share-link-btn"
                onClick={() => {
                  if (onRequireSignIn) {
                    onRequireSignIn();
                    return;
                  }
                  onShareLink();
                }}
                className="w-full h-16 px-6 lg:px-4 xl:px-6 rounded-[14px] btn-invert-subtle text-base lg:text-sm xl:text-base flex items-center justify-between whitespace-nowrap cursor-pointer"
              >
                <span>Share link</span>
                <span aria-hidden="true" className="text-xs opacity-70">
                  ↗
                </span>
              </button>
            </ScrollReveal>
          )}
        </div>
      </div>

      {/* Rounded floating toast confirmation */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:bottom-6 sm:right-6 z-50 sm:max-w-sm rounded-[18px] atmospheric-panel p-5 sm:p-6 flex items-start justify-between gap-4 sm:gap-5 shadow-2xl animate-toast-in"
        >
          <div className="min-w-0 flex-1">
            <p className="meta-key text-[#9E9990]">Export Confirmed</p>
            <p className="text-base text-[#F7F3EA] mt-1">{toast.title}</p>
            <p className="text-xs text-[#C5C0B5] mt-2 break-all">{toast.detail}</p>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="min-h-[44px] xl:min-h-0 text-xs px-3.5 xl:px-2.5 py-2 xl:py-1 rounded-full bg-white/10 text-[#F7F3EA] hover:bg-white/20 transition-colors shrink-0 cursor-pointer"
          >
            Close
          </button>
        </div>
      )}
    </section>
  );
});
