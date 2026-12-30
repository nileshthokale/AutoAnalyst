import { lazy, memo, Suspense } from 'react';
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

interface SignInScreenProps {
  onOpenLogin: () => void;
  onSampleSelected: (sample: SampleDatasetMeta) => void;
  onPrefetchDashboard?: () => void;
  onPrefetchLogin?: () => void;
  heroAnimateDelay?: number;
  onOpenPrivacy?: () => void;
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
      'Upload a CSV, Excel (.xlsx), JSON, or XML file — or open one of three built-in sample datasets in a single click.',
  },
  {
    num: '02',
    title: 'Automatic cleaning and checks',
    detail:
      'Every column type is detected automatically. Mixed dates, ₹ currency text, duplicates, and summary rows are cleaned in your browser.',
  },
  {
    num: '03',
    title: 'One-view dashboard and exports',
    detail:
      'Review plain-language Manager Questions, Key Insights, charts, alerts, and open your cleaned file directly in Power BI or download as CSV, HTML, PDF, or ZIP.',
  },
];

export const SignInScreen = memo(function SignInScreen({
  onOpenLogin,
  onSampleSelected,
  onPrefetchDashboard,
  onPrefetchLogin,
  heroAnimateDelay = 0.08,
  onOpenPrivacy,
  historyEntries = [],
  onOpenHistoryEntry,
  onDeleteHistoryEntry,
  onOpenHistoryPage,
}: SignInScreenProps) {
  const scrollToSamples = () => {
    const el = document.getElementById('section-samples');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleLoginLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onOpenLogin();
  };

  return (
    <main>
      {/* 1. Full-Viewport 100vh Iridescent Aurora Hero */}
      <AuroraHero
        scrollLabel="Sign in to start"
        onScrollCue={onOpenLogin}
        animateDelay={heroAnimateDelay}
        secondaryAction={{ label: 'Explore sample datasets ↓', onClick: scrollToSamples }}
      />

      {/* 2. Autonomous Marquee Strip */}
      <MarqueeStrip />

      {/* 3. Slim Sign-in Call-to-Action Band linking to /login (no embedded form on Home) */}
      <section
        id="section-signin"
        aria-labelledby="home-signin-cta-heading"
        className="band-primary py-12 md:py-16 xl:py-20 scroll-mt-12"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="atmospheric-panel rounded-[24px] p-6 sm:p-8 md:p-10 xl:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-10">
            <div className="max-w-[40rem]">
              <p className="meta-key text-[#9E9990] mb-3">Free Account</p>
              <h2
                id="home-signin-cta-heading"
                className="font-serif-display text-2xl sm:text-3xl xl:text-4xl text-[#F7F3EA] leading-[1.12] tracking-[-0.02em]"
              >
                Ready to analyse your own spreadsheet?
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#C5C0B5] leading-relaxed">
                Sign in with Google or create a free email account — no card required, takes 10
                seconds. Your files stay in your browser and are never uploaded.
                {onOpenPrivacy && (
                  <>
                    {' '}
                    <button
                      type="button"
                      onClick={onOpenPrivacy}
                      className="link-slide text-[#F7F3EA] hover:opacity-80 cursor-pointer ml-1"
                    >
                      Privacy
                    </button>
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <a
                href="/login"
                onClick={handleLoginLinkClick}
                onPointerEnter={onPrefetchLogin}
                onTouchStart={onPrefetchLogin}
                onFocus={onPrefetchLogin}
                className="h-13 px-7 rounded-full bg-[#F7F3EA] text-[#111114] hover:opacity-90 transition-opacity text-sm font-medium inline-flex items-center justify-center gap-2.5 whitespace-nowrap cursor-pointer"
              >
                <span>Sign in or create free account</span>
                <span aria-hidden="true">→</span>
              </a>
              <button
                type="button"
                onClick={scrollToSamples}
                className="h-13 px-6 rounded-full border border-[#F7F3EA]/22 text-[#F7F3EA] hover:bg-[#F7F3EA]/10 transition-colors text-sm sm:text-xs tracking-[0.02em] inline-flex items-center justify-center whitespace-nowrap cursor-pointer"
              >
                Try a sample first ↓
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Built-in Sample Datasets — Open for instant guest trial without sign-in */}
      <section
        id="section-samples"
        className="band-contrast min-h-0 xl:min-h-[92svh] flex flex-col justify-center py-16 md:py-24 lg:py-32 xl:py-48 scroll-mt-12"
        aria-labelledby="guest-sample-datasets-heading"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal>
            <p className="meta-key mb-4 sm:mb-6">Sample Data · No Sign-In Required</p>
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-8">
              <h2 id="guest-sample-datasets-heading" className="type-mega max-w-[54rem]">
                Try real datasets.
              </h2>
              <p className="text-base text-[var(--band-secondary)] max-w-[24rem]">
                Explore every dashboard style, Customise panel, and chart on any built-in sample right now — sign in only when you upload your own file or download reports.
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

      {/* 5. How It Works editorial overview — Full-Height Scene with Giant Numbered Rows */}
      <section
        id="section-how-it-works"
        aria-labelledby="heading-signin-how"
        className="band-primary min-h-0 xl:min-h-[92svh] flex flex-col justify-center py-16 md:py-24 lg:py-32 xl:py-48 scroll-mt-12"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal className="atmospheric-panel rounded-[24px] p-6 md:p-10 lg:p-16 xl:p-24">
            <p className="meta-key text-[#9E9990] mb-4 sm:mb-6">How It Works</p>
            <h2
              id="heading-signin-how"
              className="type-serif-statement text-[#F7F3EA] max-w-[52rem]"
            >
              Three automatic steps. Clear answers in one run.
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

      {/* 5. Free tools — all 8 mini-tools, no sign-in */}
      <FreeToolsSection />

      {/* 6. SEO Product Guide, Use Cases, Honest Comparison & FAQ (lazy below-the-fold) */}
      <Suspense fallback={null}>
        <SeoLandingContent />
      </Suspense>
    </main>
  );
});
