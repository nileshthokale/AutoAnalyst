import { motion, useReducedMotion } from 'motion/react';
import { formatIndianNumber } from '../engine/formatters';
import type { AnalysisReport } from '../engine/types';
import { EDITORIAL_EASE, ScrollReveal, VIEWPORT_ONCE } from './MotionPrimitives';

interface SignalsSectionProps {
  report: AnalysisReport;
  bandClass?: 'band-primary' | 'band-contrast';
  sectionNumber?: string;
  showAlerts?: boolean;
  showCorrelations?: boolean;
}

export function SignalsSection({
  report,
  bandClass = 'band-contrast',
  sectionNumber = '03',
  showAlerts = true,
  showCorrelations = true,
}: SignalsSectionProps) {
  const { anomalyAlerts, topCorrelations } = report;
  const prefersReduced = useReducedMotion();

  if (!showAlerts && !showCorrelations) return null;

  const headingTitle =
    showAlerts && showCorrelations
      ? 'Anomaly Alerts & Top Connections'
      : showAlerts
        ? 'Anomaly & Extreme Value Alerts'
        : 'Top Correlations';

  const headingSubtitle =
    showAlerts && showCorrelations
      ? 'Unusually extreme entries to double-check, and the strongest links between numbers in your file.'
      : showAlerts
        ? 'Unusually extreme entries to double-check in your file.'
        : 'The strongest links showing how numbers move together in your file.';

  return (
    <section
      id="section-signals"
      aria-labelledby="heading-signals"
      className={`${bandClass} py-16 md:py-24 xl:py-32 scroll-mt-20 print-break-inside-avoid`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <ScrollReveal>
          <p className="meta-key mb-4">{sectionNumber} · Signals</p>
          <h2 id="heading-signals" className="type-section max-w-[48rem]">
            {headingTitle}
          </h2>
          <p className="mt-4 sm:mt-5 type-body text-[var(--band-secondary)] max-w-[44rem]">
            {headingSubtitle}
          </p>
        </ScrollReveal>

        <div
          className={`mt-8 sm:mt-12 grid grid-cols-1 ${
            showAlerts && showCorrelations ? 'lg:grid-cols-2' : ''
          } gap-6 sm:gap-8 items-start`}
        >
          {/* Left column: Anomaly / Extreme Alerts */}
          {showAlerts && (
            <div>
              <ScrollReveal y={16}>
                <p className="meta-key mb-4 sm:mb-5">Anomaly &amp; Extreme Value Alerts</p>
              </ScrollReveal>

              {anomalyAlerts.length === 0 ? (
                <ScrollReveal className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-8 text-[15px] sm:text-base text-[var(--band-secondary)]">
                  No extreme or unusual numeric values stood out in this dataset — all numeric columns
                  sit comfortably within their normal range.
                </ScrollReveal>
              ) : (
                <div
                  className={
                    showCorrelations
                      ? 'space-y-4'
                      : 'grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6'
                  }
                >
                  {anomalyAlerts.map((alert, idx) => (
                    <ScrollReveal
                      key={alert.id}
                      as="article"
                      delay={idx * 0.06}
                      className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 md:p-6 xl:p-8"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-3">
                        <h3 className="font-serif-display text-2xl text-[var(--band-display)]">
                          {alert.columnLabel}
                        </h3>
                        <span className="rounded-full bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)] px-3.5 py-1 text-xs font-medium tabular-nums whitespace-nowrap shrink-0">
                          {formatIndianNumber(alert.count)}{' '}
                          {alert.count === 1 ? 'alert' : 'alerts'}
                        </span>
                      </div>

                      <p className="mt-3 sm:mt-4 text-[15px] sm:text-base text-[var(--band-secondary)] leading-relaxed">
                        {alert.summary}
                      </p>

                      <div className="mt-5 sm:mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 rounded-[10px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-4">
                        <div className="min-w-0">
                          <div className="meta-key">Typical Range</div>
                          <div className="text-sm text-[var(--band-fg)] mt-1 tabular-nums break-words">
                            {alert.typicalRange}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="meta-key">Highest Entry</div>
                          <div className="text-sm text-[var(--band-fg)] mt-1 tabular-nums break-words">
                            {alert.highestValue}
                          </div>
                        </div>
                      </div>
                    </ScrollReveal>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Right column: Top Correlations / Connections */}
          {showCorrelations && (
            <div>
              <ScrollReveal y={16} delay={0.05}>
                <p className="meta-key mb-4 sm:mb-5">Top Correlations (How Numbers Move Together)</p>
              </ScrollReveal>

              {topCorrelations.length === 0 ? (
                <ScrollReveal
                  delay={0.08}
                  className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-8 text-[15px] sm:text-base text-[var(--band-secondary)]"
                >
                  No strong linear links stood out between pairs of numeric columns — each number moves
                  mostly on its own.
                </ScrollReveal>
              ) : (
                <div
                  className={
                    showAlerts
                      ? 'space-y-4'
                      : 'grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6'
                  }
                >
                  {topCorrelations.map((pair, idx) => (
                    <ScrollReveal
                      key={pair.id}
                      as="article"
                      delay={0.05 + idx * 0.06}
                      className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 md:p-6 xl:p-8"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2 sm:gap-3">
                        <h3 className="text-lg sm:text-xl font-light text-[var(--band-fg)]">
                          {pair.colALabel} ↔ {pair.colBLabel}
                        </h3>
                        <span className="text-xs text-[var(--band-secondary)] sm:whitespace-nowrap shrink-0">
                          {pair.strengthLabel} ·{' '}
                          {pair.direction === 'same' ? 'Move together ↗' : 'Move opposite ↘'}
                        </span>
                      </div>

                      {/* Muted aurora strength bar */}
                      <div className="mt-4 h-2.5 w-full rounded-full bg-[var(--band-chart-track)] overflow-hidden">
                        <motion.div
                          className="h-full rounded-full"
                          initial={prefersReduced ? false : { scaleX: 0 }}
                          whileInView={{ scaleX: 1 }}
                          viewport={VIEWPORT_ONCE}
                          transition={{
                            duration: 0.65,
                            delay: 0.1 + idx * 0.06,
                            ease: EDITORIAL_EASE,
                          }}
                          style={{
                            width: `${pair.strengthPct}%`,
                            transformOrigin: 'left center',
                            background:
                              pair.direction === 'same'
                                ? 'linear-gradient(90deg, var(--band-chart-primary) 0%, var(--band-chart-tertiary) 100%)'
                                : 'linear-gradient(90deg, var(--band-chart-secondary) 0%, var(--band-chart-warm) 100%)',
                          }}
                        />
                      </div>

                      <p className="mt-4 text-[15px] sm:text-base text-[var(--band-secondary)] leading-relaxed">
                        {pair.summary}
                      </p>
                      <p className="mt-3 text-xs text-[var(--band-muted)]">{pair.basis}</p>
                    </ScrollReveal>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
