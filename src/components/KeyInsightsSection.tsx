import { memo, useState } from 'react';
import type { AnalysisReport } from '../engine/types';
import { AccordionPanel, PlusToggleIcon, ScrollReveal } from './MotionPrimitives';

interface KeyInsightsSectionProps {
  report: AnalysisReport;
  bandClass?: 'band-primary' | 'band-contrast';
  sectionNumber?: string;
  maxItems?: number;
  title?: string;
  subtitle?: string;
}

export const KeyInsightsSection = memo(function KeyInsightsSection({
  report,
  bandClass = 'band-primary',
  sectionNumber = '02',
  maxItems,
  title = 'Key Insights',
  subtitle = 'Patterns, gaps, and unusual spikes found automatically in your numbers — in plain words.',
}: KeyInsightsSectionProps) {
  const insights = typeof maxItems === 'number' ? report.insights.slice(0, maxItems) : report.insights;
  const [openCalcIds, setOpenCalcIds] = useState<Record<string, boolean>>({});

  const toggleCalc = (id: string) => {
    setOpenCalcIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      id="section-insights"
      aria-labelledby="heading-insights"
      className={`${bandClass} py-16 md:py-24 xl:py-32 scroll-mt-20 print-break-inside-avoid`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <ScrollReveal>
          <p className="meta-key mb-4">{sectionNumber} · Findings</p>
          <h2 id="heading-insights" className="type-section max-w-[48rem]">
            {title}
          </h2>
          <p className="mt-4 sm:mt-5 type-body text-[var(--band-secondary)] max-w-[44rem]">
            {subtitle}
          </p>
        </ScrollReveal>

        {insights.length === 0 ? (
          <ScrollReveal className="mt-8 sm:mt-12 p-5 sm:p-10 rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] type-body text-[var(--band-secondary)] max-w-[48rem]">
            No extreme dominance, sharp period swings, or unusual outliers stood out in this dataset
            — activity is evenly balanced across categories and dates.
          </ScrollReveal>
        ) : (
          <div className={`mt-8 sm:mt-12 grid grid-cols-1 ${insights.length === 3 ? 'lg:grid-cols-3' : 'md:grid-cols-2'} gap-4 sm:gap-6`}>
            {insights.map((insight, idx) => {
              const isOpen = Boolean(openCalcIds[insight.id]);

              return (
                <ScrollReveal
                  key={insight.id}
                  as="article"
                  delay={(idx % 2) * 0.08}
                  className="p-5 md:p-7 xl:p-10 rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] flex flex-col justify-between"
                >
                  <div>
                    <div className="meta-key">
                      0{idx + 1} · {insight.categoryLabel}
                    </div>
                    <h3 className="mt-3 sm:mt-4 font-serif-display text-2xl xl:text-3xl text-[var(--band-display)] leading-[1.18] sm:leading-[1.16]">
                      {insight.headline}
                    </h3>
                    <p className="mt-3 sm:mt-4 text-[15px] sm:text-base text-[var(--band-secondary)] leading-relaxed">
                      {insight.explanation}
                    </p>
                  </div>

                  <div className="mt-6 sm:mt-8 pt-4 sm:pt-5 border-t border-[var(--line-hairline)]">
                    <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                      <span className="text-xs text-[var(--band-muted)]">{insight.basis}</span>

                      <button
                        type="button"
                        onClick={() => toggleCalc(insight.id)}
                        aria-expanded={isOpen}
                        className="no-print min-h-[44px] xl:min-h-0 px-4 py-2 rounded-full btn-invert-surface text-xs tracking-[0.03em] inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>{isOpen ? 'Hide calculation' : 'Show calculation'}</span>
                        <PlusToggleIcon isOpen={isOpen} />
                      </button>
                    </div>

                    <AccordionPanel isOpen={isOpen}>
                      <div className="mt-4 p-4 sm:p-5 rounded-[10px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-sm text-[var(--band-secondary)] tabular-nums leading-relaxed">
                        {insight.calculation}
                      </div>
                    </AccordionPanel>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
});
