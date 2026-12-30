import { lazy, memo, Suspense, useRef, useState } from 'react';
import { formatIndianNumber } from '../engine/formatters';
import type { HistoryEntrySummary } from '../engine/historyStore';
import { SAMPLE_CATALOG } from '../engine/sampleCatalog';
import type { SampleDatasetMeta } from '../engine/sampleCatalog';
import { AuroraHero } from './AuroraHero';
import { FreeToolsSection } from './FreeToolsSection';
import { HomeHistorySection } from './HomeHistorySection';
import { MarqueeStrip } from './MarqueeStrip';
import { ScrollReveal } from './MotionPrimitives';

const SeoLandingContent = lazy(() =>
  import('./SeoLandingContent').then((m) => ({ default: m.SeoLandingContent }))
);

interface UploadScreenProps {
  onFileSelected: (file: File) => void;
  onPasteData: (text: string) => void;
  onSampleSelected: (sample: SampleDatasetMeta) => void;
  onPrefetchDashboard?: () => void;
  errorMessage: string | null;
  onClearError: () => void;
  hasActiveReport?: boolean;
  onOpenDashboard?: () => void;
  heroAnimateDelay?: number;
  historyEntries?: HistoryEntrySummary[];
  onOpenHistoryEntry?: (id: string) => void;
  onDeleteHistoryEntry?: (id: string) => void;
  onOpenHistoryPage?: () => void;
}

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    title: 'Drop any data file',
    detail:
      'Upload a CSV, Excel (.xlsx), JSON, or XML file — or pick one of the built-in sample datasets above with one click.',
  },
  {
    num: '02',
    title: 'Automatic cleaning and checks',
    detail:
      'AutoAnalyst detects column types, converts messy dates and ₹ text amounts, drops duplicate and total rows, and flags unusual values.',
  },
  {
    num: '03',
    title: 'One-view dashboard and exports',
    detail:
      'Read Manager Questions, Key Insights, charts, anomaly alerts, and top links in one place — then download or open directly in Power BI.',
  },
];

export const UploadScreen = memo(function UploadScreen({
  onFileSelected,
  onPasteData,
  onSampleSelected,
  onPrefetchDashboard,
  errorMessage,
  onClearError,
  hasActiveReport,
  onOpenDashboard,
  heroAnimateDelay = 0.08,
  historyEntries = [],
  onOpenHistoryEntry,
  onDeleteHistoryEntry,
  onOpenHistoryPage,
}: UploadScreenProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [inputMode, setInputMode] = useState<'file' | 'paste'>('file');
  const [pastedText, setPastedText] = useState('');
  const [pasteInlineError, setPasteInlineError] = useState<string | null>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
      e.target.value = '';
    }
  };

  const scrollToUpload = () => {
    const el = document.getElementById('section-upload');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <main>
      {/* 1. Full-Viewport 100vh Iridescent Aurora Hero */}
      <AuroraHero
        scrollLabel="Drop a file"
        onScrollCue={scrollToUpload}
        animateDelay={heroAnimateDelay}
        secondaryAction={
          hasActiveReport && onOpenDashboard
            ? { label: 'Return to last dashboard →', onClick: onOpenDashboard }
            : undefined
        }
      />

      {/* 2. Autonomous Marquee Strip between Hero & Upload */}
      <MarqueeStrip />

      {/* 3. Upload Panel — Full-Height Editorial Scene (10–12rem desktop padding, 6–8rem tablet, ~4rem mobile) & 24px Rounded Aurora Drop Field */}
      <section
        id="section-upload"
        className="band-primary min-h-0 xl:min-h-[92svh] flex flex-col justify-center py-16 md:py-24 lg:py-32 xl:py-48 scroll-mt-12"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal className="max-w-[68rem]">
            <p className="meta-key mb-4 sm:mb-6">Start Analysis</p>
            <h2 className="type-mega">Drop your file.</h2>
            <p className="mt-5 sm:mt-8 font-serif-display text-xl md:text-3xl xl:text-4xl text-[var(--band-secondary)] max-w-[44rem]">
              No configuration or column mapping — one drop cleans your data and opens a complete
              executive dashboard.
            </p>
          </ScrollReveal>

          {/* Friendly error block */}
          {(errorMessage || pasteInlineError) && (
            <div
              role="alert"
              className="mt-8 sm:mt-12 p-5 sm:p-8 rounded-[20px] atmospheric-panel flex flex-col sm:flex-row sm:items-start justify-between gap-4 sm:gap-6 animate-toast-in"
            >
              <div>
                <p className="meta-key text-[#C5C0B5]">
                  {inputMode === 'paste' ? 'Paste error' : 'File error'}
                </p>
                <p className="mt-2 type-body text-[#F7F3EA]">
                  {inputMode === 'paste'
                    ? 'We couldn’t read that pasted table'
                    : 'We couldn’t read that file'}
                </p>
                <p className="mt-1 text-sm text-[#C5C0B5] max-w-[48rem]">
                  {pasteInlineError ?? errorMessage}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPasteInlineError(null);
                  onClearError();
                }}
                aria-label="Dismiss error message"
                className="min-h-[44px] xl:min-h-0 text-xs px-5 py-2.5 xl:px-4 xl:py-2 rounded-full bg-[#F7F3EA] text-[#111114] hover:opacity-85 transition-opacity shrink-0 self-start cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Input Mode Switcher: Upload file | Paste data */}
          <ScrollReveal delay={0.05} className="mt-10 md:mt-12 xl:mt-14">
            <div
              role="tablist"
              aria-label="Choose how to provide your data"
              className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--band-alt)] border border-[var(--line-hairline)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'file'}
                onClick={() => {
                  setInputMode('file');
                  setPasteInlineError(null);
                  onClearError();
                }}
                className={`h-10 px-5 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  inputMode === 'file'
                    ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)]'
                    : 'text-[var(--band-secondary)] hover:text-[var(--band-fg)]'
                }`}
              >
                Upload file
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'paste'}
                onClick={() => {
                  setInputMode('paste');
                  setPasteInlineError(null);
                  onClearError();
                }}
                className={`h-10 px-5 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  inputMode === 'paste'
                    ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)]'
                    : 'text-[var(--band-secondary)] hover:text-[var(--band-fg)]'
                }`}
              >
                Paste data
              </button>
            </div>
          </ScrollReveal>

          {/* Rounded 24px Visual Aurora Drag-and-Drop OR Paste Table Panel */}
          <ScrollReveal delay={0.08}>
            {inputMode === 'file' ? (
              <div
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onPointerEnter={onPrefetchDashboard}
                onTouchStart={onPrefetchDashboard}
                className={`mt-4 p-6 md:p-10 lg:p-14 xl:p-20 rounded-[24px] border border-[var(--line-hairline)] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isDragging ? 'atmospheric-panel scale-[1.005]' : 'aurora-panel'
                }`}
              >
                <input
                  ref={inputRef}
                  id="file-upload-input"
                  type="file"
                  accept=".csv,.xlsx,.xls,.json,.xml,.tsv"
                  onChange={handleFileChange}
                  aria-label="Upload data file (CSV, Excel, JSON, or XML)"
                  className="sr-only"
                />

                <div className="max-w-[48rem]">
                  <p
                    className={`meta-key ${
                      isDragging ? 'text-[#C5C0B5]' : 'text-[#111114]/65 dark:text-[#F7F3EA]/70'
                    }`}
                  >
                    CSV · Excel (.xlsx) · JSON · XML · Runs locally in your browser
                  </p>

                  <h3
                    className={`mt-4 sm:mt-6 font-serif-display text-2xl md:text-4xl xl:text-5xl leading-[1.12] sm:leading-[1.08] ${
                      isDragging ? 'text-[#F7F3EA]' : 'text-[#111114] dark:text-[#F7F3EA]'
                    }`}
                  >
                    {isDragging
                      ? 'Release to analyse your file now.'
                      : 'Drag and drop your file anywhere in this panel.'}
                  </h3>

                  <div className="mt-8 sm:mt-12 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-4 sm:gap-6">
                    <button
                      type="button"
                      onClick={() => inputRef.current?.click()}
                      onPointerEnter={onPrefetchDashboard}
                      onTouchStart={onPrefetchDashboard}
                      onFocus={onPrefetchDashboard}
                      className={`w-full sm:w-auto h-14 px-6 sm:px-8 rounded-full text-sm font-medium tracking-[0.02em] whitespace-nowrap cursor-pointer transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        isDragging
                          ? 'bg-[#F7F3EA] text-[#111114]'
                          : 'nav-pill-solid'
                      }`}
                    >
                      Choose a file from your device
                    </button>

                    <p
                      className={`text-sm sm:text-xs tracking-[0.02em] sm:tracking-[0.03em] ${
                        isDragging ? 'text-[#C5C0B5]' : 'text-[#111114]/70 dark:text-[#F7F3EA]/70'
                      }`}
                    >
                      Processed on this device · Full-file analysis · Nothing leaves your browser
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 p-6 md:p-10 lg:p-12 xl:p-14 rounded-[24px] aurora-panel border border-[var(--line-hairline)]">
                <div className="max-w-[58rem]">
                  <p className="meta-key text-[#111114]/65 dark:text-[#F7F3EA]/70">
                    Excel · Google Sheets · CSV · TSV · Semicolon · Pipe
                  </p>
                  <h3 className="mt-3 sm:mt-4 font-serif-display text-2xl md:text-4xl leading-[1.12] text-[#111114] dark:text-[#F7F3EA]">
                    Paste a table directly from your spreadsheet.
                  </h3>
                  <label htmlFor="paste-data-textarea" className="sr-only">
                    Paste a table copied from Excel, Google Sheets or any CSV text
                  </label>
                  <textarea
                    id="paste-data-textarea"
                    rows={9}
                    value={pastedText}
                    onChange={(e) => {
                      setPastedText(e.target.value);
                      if (pasteInlineError) setPasteInlineError(null);
                      if (errorMessage) onClearError();
                    }}
                    placeholder="Paste a table copied from Excel, Google Sheets or any CSV text"
                    className="mt-5 sm:mt-6 w-full rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-4 sm:p-5 text-sm text-[var(--band-fg)] placeholder:text-[var(--band-muted)] leading-relaxed tabular-nums resize-y focus:outline-none focus:ring-2 focus:ring-[var(--band-inv-bg)]/40"
                  />

                  <div className="mt-5 sm:mt-6 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (!pastedText.trim()) {
                            setPasteInlineError(
                              'Paste a table copied from Excel, Google Sheets, or any CSV text — include a header row and at least two rows of data.'
                            );
                            return;
                          }
                          setPasteInlineError(null);
                          onPasteData(pastedText);
                        }}
                        className="w-full sm:w-auto h-13 sm:h-14 px-7 rounded-full nav-pill-solid text-sm font-medium tracking-[0.02em] whitespace-nowrap cursor-pointer"
                      >
                        Analyse pasted data
                      </button>
                      {pastedText.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPastedText('');
                            setPasteInlineError(null);
                            onClearError();
                          }}
                          className="w-full sm:w-auto h-12 px-5 rounded-full bg-[var(--band-alt)] border border-[var(--line-hairline)] text-xs font-medium text-[var(--band-fg)] hover:opacity-85 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <p className="text-xs text-[#111114]/70 dark:text-[#F7F3EA]/70">
                      First row is read as headers · Tab, comma, semicolon, and pipe separators detected automatically
                    </p>
                  </div>
                </div>
              </div>
            )}
          </ScrollReveal>
        </div>
      </section>

      {/* 4. Built-in Sample Datasets — Full-Height Scene & Large Editorial Cards */}
      <section
        id="section-samples"
        className="band-contrast min-h-0 xl:min-h-[92svh] flex flex-col justify-center py-16 md:py-24 lg:py-32 xl:py-48 scroll-mt-12"
        aria-labelledby="sample-datasets-heading"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal>
            <p className="meta-key mb-4 sm:mb-6">Sample Data</p>
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-8">
              <h2 id="sample-datasets-heading" className="type-mega max-w-[54rem]">
                Try real datasets.
              </h2>
              <p className="text-base text-[var(--band-secondary)] max-w-[22rem]">
                One click runs the complete cleaning, classification, charting, and reporting pipeline.
              </p>
            </div>
          </ScrollReveal>

          <div className="mt-10 md:mt-16 xl:mt-24 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 xl:gap-8 items-stretch">
            {SAMPLE_CATALOG.map((sample, idx) => (
              <ScrollReveal key={sample.id} delay={idx * 0.08} className="flex">
                <button
                  type="button"
                  onClick={() => onSampleSelected(sample)}
                  onPointerEnter={onPrefetchDashboard}
                  onTouchStart={onPrefetchDashboard}
                  onFocus={onPrefetchDashboard}
                  className="card-invert rounded-[24px] text-left flex flex-col justify-between min-h-[260px] md:min-h-[340px] xl:min-h-[420px] p-6 md:p-8 lg:p-9 xl:p-12 w-full cursor-pointer"
                >
                  <div>
                    <div className="flex items-start justify-between gap-4 mb-6 md:mb-8 xl:mb-10">
                      <span className="text-4xl md:text-5xl xl:text-6xl font-light tracking-[-0.04em] leading-none text-[var(--band-display)] card-invert-title tabular-nums">
                        0{idx + 1}
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-2xl text-[var(--band-fg)] card-invert-arrow"
                      >
                        →
                      </span>
                    </div>

                    <p className="meta-key card-invert-meta tabular-nums mb-3 sm:mb-4">
                      {sample.rowCountLabel} · {sample.columnCountLabel}
                    </p>

                    <h3 className="font-serif-display text-2xl md:text-3xl xl:text-4xl text-[var(--band-display)] card-invert-title">
                      {sample.title}
                    </h3>
                    <p className="mt-3 sm:mt-5 text-[15px] md:text-base xl:text-lg leading-relaxed text-[var(--band-secondary)] card-invert-body">
                      {sample.subtitle}
                    </p>
                  </div>

                  <div className="mt-8 md:mt-10 xl:mt-12 pt-5 sm:pt-6 border-t border-current/12 text-sm xl:text-xs text-[var(--band-muted)] card-invert-meta">
                    {sample.highlights}
                  </div>
                </button>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* 4b. Device-only Recent History section (shown only when saved analyses exist) */}
      {historyEntries.length > 0 && onOpenHistoryEntry && onDeleteHistoryEntry && onOpenHistoryPage && (
        <HomeHistorySection
          entries={historyEntries}
          onOpenEntry={onOpenHistoryEntry}
          onDeleteEntry={onDeleteHistoryEntry}
          onOpenHistoryPage={onOpenHistoryPage}
        />
      )}

      {/* 5. Editorial Three-Step Summary — Full-Height Scene with Giant Numbered Rows */}
      <section
        id="section-how-it-works"
        aria-labelledby="how-it-works-heading"
        className="band-primary min-h-0 xl:min-h-[92svh] flex flex-col justify-center py-16 md:py-24 lg:py-32 xl:py-48 scroll-mt-12"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal className="atmospheric-panel rounded-[24px] p-6 md:p-10 lg:p-16 xl:p-24">
            <p className="meta-key text-[#9E9990] mb-4 sm:mb-6">How It Works</p>
            <h2
              id="how-it-works-heading"
              className="type-serif-statement text-[#F7F3EA] max-w-[52rem]"
            >
              Three automatic steps. Zero setup. Answers ready for your next review.
            </h2>

            <div className="mt-10 md:mt-16 xl:mt-24 border-t border-[#F7F3EA]/14">
              {HOW_IT_WORKS_STEPS.map((step, idx) => (
                <ScrollReveal
                  key={step.num}
                  delay={idx * 0.08}
                  className="py-8 md:py-12 xl:py-16 border-b border-[#F7F3EA]/14 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 xl:gap-10 items-baseline"
                >
                  <div className="lg:col-span-2">
                    <span className="text-5xl md:text-7xl xl:text-8xl font-light tracking-[-0.04em] leading-none text-[#F7F3EA]/90 tabular-nums">
                      {step.num}
                    </span>
                  </div>
                  <div className="lg:col-span-5">
                    <h3 className="font-serif-display text-2xl md:text-4xl xl:text-5xl text-[#F7F3EA] leading-[1.1] sm:leading-[1.08]">
                      {step.title}
                    </h3>
                  </div>
                  <div className="lg:col-span-5">
                    <p className="text-[15px] md:text-base xl:text-lg leading-relaxed text-[#C5C0B5]">
                      {step.detail}
                    </p>
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 6. Free tools — all 8 mini-tools, no sign-in */}
      <FreeToolsSection />

      {/* 7. SEO Product Guide, Use Cases, Honest Comparison & FAQ (lazy below-the-fold) */}
      <Suspense fallback={null}>
        <SeoLandingContent />
      </Suspense>
    </main>
  );
});
