import { memo } from 'react';
import { formatMeasure, formatPercent } from '../engine/formatters';
import type { AnalysisReport } from '../engine/types';
import { ScrollReveal } from './MotionPrimitives';

interface ManagerQuestionsSectionProps {
  report: AnalysisReport;
  bandClass?: 'band-primary' | 'band-contrast';
  sectionNumber?: string;
}

export const ManagerQuestionsSection = memo(function ManagerQuestionsSection({
  report,
  bandClass = 'band-contrast',
  sectionNumber = '01',
}: ManagerQuestionsSectionProps) {
  const { managerQuestions, periodComparison, periodComparisonNote } = report;

  return (
    <section
      id="section-questions"
      aria-labelledby="heading-questions"
      className={`${bandClass} py-16 md:py-24 xl:py-32 scroll-mt-20 print-break-inside-avoid`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <ScrollReveal>
          <p className="meta-key mb-4">{sectionNumber} · Executive Brief</p>
          <h2 id="heading-questions" className="type-section max-w-[48rem]">
            Manager Questions
          </h2>
          <p className="mt-4 sm:mt-5 type-body text-[var(--band-secondary)] max-w-[44rem]">
            Straight answers in plain language — ready to paste into an update or slide deck.
          </p>
        </ScrollReveal>

        {/* Automatic Period Comparison Strip */}
        {periodComparison ? (
          <ScrollReveal
            delay={0.06}
            className="mt-8 sm:mt-12 rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 md:p-7 xl:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6 sm:gap-8"
          >
            <div className="max-w-[44rem]">
              <div className="meta-key">
                Period Comparison · {periodComparison.latestPeriodLabel} vs{' '}
                {periodComparison.previousPeriodLabel}
                {periodComparison.isPartialPeriod && (
                  <span className="ml-2 text-[var(--band-fg)]">
                    · Partial month (daily average)
                  </span>
                )}
                {periodComparison.aggregation === 'avg' && (
                  <span className="ml-2 text-[var(--band-fg)]">· Monthly average</span>
                )}
              </div>
              <p className="mt-3 sm:mt-4 font-serif-display text-xl sm:text-3xl text-[var(--band-display)] leading-[1.24] sm:leading-[1.2]">
                {periodComparison.summarySentence}
              </p>
              <div className="mt-3 sm:mt-4 text-xs text-[var(--band-muted)]">
                {periodComparison.basis}
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-5 sm:gap-10 shrink-0">
              <div>
                <div className="meta-key">{periodComparison.previousPeriodLabel}</div>
                <div className="mt-1.5 text-xl text-[var(--band-secondary)] tabular-nums">
                  {formatMeasure(periodComparison.previousValue, {
                    isCurrency: periodComparison.isCurrency,
                    compact: true,
                  })}
                  {periodComparison.unitSuffix && (
                    <span className="text-xs text-[var(--band-muted)] ml-0.5">
                      {periodComparison.unitSuffix}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <div className="meta-key">{periodComparison.latestPeriodLabel}</div>
                <div className="mt-1.5 text-2xl sm:text-3xl font-light text-[var(--band-fg)] tabular-nums">
                  {formatMeasure(periodComparison.latestValue, {
                    isCurrency: periodComparison.isCurrency,
                    compact: true,
                  })}
                  {periodComparison.unitSuffix && (
                    <span className="text-xs text-[var(--band-muted)] ml-0.5">
                      {periodComparison.unitSuffix}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-full bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)] px-5 py-2.5 text-base font-medium tabular-nums whitespace-nowrap">
                <span aria-hidden="true" className="mr-1.5">
                  {periodComparison.direction === 'up'
                    ? '↗'
                    : periodComparison.direction === 'down'
                      ? '↘'
                      : '—'}
                </span>
                <span>
                  {periodComparison.changePct >= 0 ? '+' : ''}
                  {formatPercent(periodComparison.changePct)}
                </span>
              </div>
            </div>
          </ScrollReveal>
        ) : (
          periodComparisonNote && (
            <ScrollReveal
              delay={0.06}
              className="mt-8 sm:mt-12 px-5 sm:px-8 py-5 sm:py-6 rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] text-base text-[var(--band-secondary)] max-w-[48rem]"
            >
              <span className="meta-key text-[var(--band-fg)] block mb-2">
                Period Comparison Note
              </span>
              {periodComparisonNote}
            </ScrollReveal>
          )
        )}

        {/* Q&A Grid */}
        <div className="mt-6 sm:mt-8 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {managerQuestions.map((item, idx) => (
            <ScrollReveal
              key={item.id}
              as="article"
              delay={(idx % 2) * 0.08}
              className="p-5 md:p-7 xl:p-10 rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] flex flex-col justify-between"
            >
              <div>
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-2 lg:gap-6">
                  <h3 className="meta-key">{item.question}</h3>
                  <span className="font-serif-display text-2xl xl:text-3xl text-[var(--band-display)] lg:whitespace-nowrap break-words shrink-0 tabular-nums">
                    {item.highlightValue}
                  </span>
                </div>

                <p className="mt-4 sm:mt-6 type-body text-[var(--band-fg)]">{item.answer}</p>
              </div>

              <div className="mt-6 sm:mt-8 pt-4 border-t border-[var(--line-hairline)] text-xs text-[var(--band-muted)]">
                {item.basis}
              </div>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
});
