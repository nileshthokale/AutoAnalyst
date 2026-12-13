import { memo, useState } from 'react';
import { formatIndianNumber } from '../engine/formatters';
import type { AnalysisReport } from '../engine/types';
import { AnimatedNumber } from './AnimatedNumber';
import { AccordionPanel, PlusToggleIcon, ScrollReveal } from './MotionPrimitives';

interface HealthScoreSectionProps {
  report: AnalysisReport;
  bandClass?: 'band-primary' | 'band-contrast';
  sectionNumber?: string;
}

export const HealthScoreSection = memo(function HealthScoreSection({
  report,
  bandClass = 'band-contrast',
  sectionNumber = '05',
}: HealthScoreSectionProps) {
  const { health, cleaningLog, skippedColumns } = report;
  const [showLog, setShowLog] = useState(true);
  const [showWhy, setShowWhy] = useState(false);
  // Older stored/shared reports predate the breakdown; hide the panel for them.
  const breakdown = health.breakdown ?? [];
  const totalDeduction = Math.round(breakdown.reduce((s, b) => s + b.penalty, 0) * 10) / 10;

  // Semicircular SVG gauge geometry
  const radius = 80;
  const circumference = Math.PI * radius;
  const clampedScore = Math.max(0, Math.min(100, health.score));
  const strokeOffset = circumference * (1 - clampedScore / 100);

  const cleaningMetaRows = [
    { key: 'Status', value: `${health.label} (${health.score}/100)` },
    { key: 'Completeness', value: `${health.completenessPct}% non-blank cells` },
    { key: 'Duplicates Removed', value: formatIndianNumber(health.duplicateRowsRemoved) },
    { key: 'Auto-Fixed Values', value: formatIndianNumber(health.brokenValuesFixed) },
    { key: 'Cleaning Actions', value: `${cleaningLog.length} logged` },
  ];

  return (
    <section
      id="section-health"
      aria-labelledby="heading-health"
      className={`${bandClass} py-16 md:py-24 xl:py-32 scroll-mt-20 print-break-inside-avoid`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <ScrollReveal>
          <p className="meta-key mb-4">{sectionNumber} · Data Health</p>
          <h2 id="heading-health" className="type-section max-w-[48rem]">
            Data Health Score &amp; Cleaning Summary
          </h2>
        </ScrollReveal>

        <div className="mt-8 sm:mt-14 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          {/* Left: Aurora semicircular gauge & Case-Study Hairline Metadata Table */}
          <ScrollReveal className="lg:col-span-5 rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 md:p-7 xl:p-10">
            <div className="flex flex-col items-center text-center">
              <div className="relative w-[224px] h-[134px]">
                <svg
                  viewBox="0 0 200 118"
                  className="w-full h-full overflow-visible"
                  role="img"
                  aria-label={`Data health score ${health.score} out of 100, rated ${health.label}`}
                >
                  <defs>
                    <linearGradient id="healthAuroraGrad" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="var(--band-chart-primary)" />
                      <stop offset="52%" stopColor="var(--band-chart-tertiary)" />
                      <stop offset="100%" stopColor="var(--band-chart-secondary)" />
                    </linearGradient>
                  </defs>

                  <path
                    d="M 20 100 A 80 80 0 0 1 180 100"
                    fill="none"
                    stroke="var(--band-chart-track)"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 20 100 A 80 80 0 0 1 180 100"
                    fill="none"
                    stroke="url(#healthAuroraGrad)"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeOffset}
                  />
                </svg>
                <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
                  <div className="font-serif-display text-5xl text-[var(--band-display)] leading-none tabular-nums">
                    <AnimatedNumber value={health.score} />
                    <span className="font-sans text-base text-[var(--band-muted)] ml-1">/100</span>
                  </div>
                  <span className="mt-2.5 meta-key text-[var(--band-secondary)]">
                    {health.label}
                  </span>
                </div>
              </div>
            </div>

            {/* Case-study hairline metadata table for cleaning summary */}
            <dl className="mt-8 sm:mt-10 meta-table">
              {cleaningMetaRows.map((row) => (
                <div
                  key={row.key}
                  className="meta-row py-3 flex items-baseline justify-between gap-4"
                >
                  <dt className="meta-key shrink-0">{row.key}</dt>
                  <dd className="text-sm text-[var(--band-fg)] text-right tabular-nums break-words min-w-0">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>

            {/* Why is my score X? — exact deduction breakdown */}
            {breakdown.length > 0 && (
              <div className="mt-6 border-t border-[var(--line-hairline)] pt-5">
                <button
                  type="button"
                  onClick={() => setShowWhy((v) => !v)}
                  aria-expanded={showWhy}
                  className="w-full min-h-[44px] flex items-center justify-between gap-4 text-left cursor-pointer group"
                >
                  <span className="text-base font-light text-[var(--band-fg)]">
                    Why is my score {health.score}?
                  </span>
                  <span className="inline-flex items-center gap-2.5 text-xs tracking-[0.04em] text-[var(--band-fg)] shrink-0">
                    <span>{showWhy ? 'Hide breakdown' : 'Show breakdown'}</span>
                    <PlusToggleIcon isOpen={showWhy} />
                  </span>
                </button>

                <AccordionPanel isOpen={showWhy}>
                  <div className="mt-4 meta-table">
                    <div className="meta-row py-3 flex items-baseline justify-between gap-4">
                      <span className="meta-key shrink-0">Starting score</span>
                      <span className="text-sm text-[var(--band-fg)] tabular-nums">100</span>
                    </div>
                    {breakdown.map((item) => (
                      <div
                        key={item.key}
                        className="meta-row py-3 flex flex-col gap-1"
                      >
                        <div className="flex items-baseline justify-between gap-4">
                          <span className="text-sm text-[var(--band-fg)]">{item.label}</span>
                          <span className="text-sm text-[var(--band-fg)] tabular-nums shrink-0">
                            {item.penalty > 0 ? `−${item.penalty}` : '−0'}
                          </span>
                        </div>
                        <span className="text-xs text-[var(--band-secondary)] leading-relaxed">
                          {item.detail}
                        </span>
                      </div>
                    ))}
                    <div className="meta-row py-3 flex items-baseline justify-between gap-4">
                      <span className="meta-key shrink-0">Total deductions</span>
                      <span className="text-sm text-[var(--band-fg)] tabular-nums">
                        −{totalDeduction}
                      </span>
                    </div>
                    <div className="meta-row py-3 flex items-baseline justify-between gap-4">
                      <span className="meta-key shrink-0">Final score</span>
                      <span className="text-sm text-[var(--band-fg)] tabular-nums">
                        {health.score}/100
                      </span>
                    </div>
                    <p className="pt-3 text-xs text-[var(--band-secondary)] leading-relaxed">
                      The score starts at 100. Each row above is what that check cost —
                      the final score is 100 minus these deductions, rounded to a whole
                      number, and never below 18.
                      {health.floorApplied
                        ? ' The 18-point floor applied here: the raw total was lower.'
                        : ''}
                    </p>
                  </div>
                </AccordionPanel>
              </div>
            )}
          </ScrollReveal>

          {/* Right: Top quality checks in plain words */}
          <div className="lg:col-span-7 space-y-5 sm:space-y-6">
            <ScrollReveal y={16}>
              <p className="meta-key">Top Quality Checks in Plain Words</p>
            </ScrollReveal>

            <ul className="space-y-4">
              {health.issues.map((issue, idx) => {
                const severityLabel =
                  issue.severity === 'high'
                    ? 'Attention'
                    : issue.severity === 'medium'
                      ? 'Note'
                      : 'Clear';

                return (
                  <ScrollReveal
                    key={idx}
                    as="li"
                    delay={idx * 0.06}
                    className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-7"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <span className="text-lg font-light text-[var(--band-fg)]">
                        {issue.title}
                      </span>
                      <span className="meta-key shrink-0">{severityLabel}</span>
                    </div>
                    <p className="mt-2 text-sm sm:text-base text-[var(--band-secondary)] leading-relaxed max-w-[44rem]">
                      {issue.detail}
                    </p>
                  </ScrollReveal>
                );
              })}
            </ul>

            {/* Skipped low-confidence columns callout */}
            {skippedColumns.length > 0 && (
              <ScrollReveal
                delay={0.08}
                className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-7"
              >
                <p className="meta-key text-[var(--band-fg)] mb-3">
                  Skipped Columns (Low Confidence)
                </p>
                <ul className="space-y-2 text-sm text-[var(--band-secondary)] tabular-nums">
                  {skippedColumns.map((s) => (
                    <li key={s.name}>
                      {s.reason} ({s.confidence}% confidence)
                    </li>
                  ))}
                </ul>
              </ScrollReveal>
            )}
          </div>
        </div>

        {/* Cleaning Log Accordion Strip with hairline rows & rotating '+' */}
        <ScrollReveal className="mt-8 sm:mt-10 rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 md:p-7 xl:p-8">
          <button
            type="button"
            onClick={() => setShowLog((v) => !v)}
            aria-expanded={showLog}
            className="w-full min-h-[44px] xl:min-h-0 flex items-center justify-between gap-4 text-left cursor-pointer group"
          >
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-serif-display text-2xl text-[var(--band-display)]">
                Cleaning Log
              </span>
              <span className="meta-key">
                · {cleaningLog.length} automatic {cleaningLog.length === 1 ? 'action' : 'actions'}
              </span>
            </div>
            <span className="inline-flex items-center gap-2.5 text-xs tracking-[0.04em] text-[var(--band-fg)] shrink-0">
              <span>{showLog ? 'Hide log' : 'Show log'}</span>
              <PlusToggleIcon isOpen={showLog} />
            </span>
          </button>

          <AccordionPanel isOpen={showLog}>
            <div className="mt-5 sm:mt-6 meta-table">
              {cleaningLog.length === 0 ? (
                <p className="py-5 text-base text-[var(--band-secondary)]">
                  Your file was already cleanly formatted — no automatic fixes were needed.
                </p>
              ) : (
                cleaningLog.map((action) => (
                  <div
                    key={action.id}
                    className="meta-row py-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2"
                  >
                    <span className="text-base text-[var(--band-fg)]">{action.summary}</span>
                    <span className="text-sm text-[var(--band-secondary)] sm:text-right">
                      {action.detail}
                    </span>
                  </div>
                ))
              )}
            </div>
          </AccordionPanel>
        </ScrollReveal>
      </div>
    </section>
  );
});
