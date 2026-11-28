import { useState } from 'react';
import { formatIndianNumber } from '../engine/formatters';
import {
  formatHistoryDate,
  HISTORY_PRIVACY_NOTE,
  MAX_HISTORY_ENTRIES,
} from '../engine/historyStore';
import type { HistoryEntrySummary } from '../engine/historyStore';
import { HeroBlock, HeroLines, ScrollReveal } from './MotionPrimitives';

interface HistoryPageProps {
  entries: HistoryEntrySummary[];
  isLoading?: boolean;
  onOpenEntry: (id: string) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onStartNewAnalysis: () => void;
  onExploreSamples: () => void;
}

export function HistoryPage({
  entries,
  isLoading = false,
  onOpenEntry,
  onDeleteEntry,
  onClearAll,
  onStartNewAnalysis,
  onExploreSamples,
}: HistoryPageProps) {
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const handleConfirmClearAll = () => {
    setConfirmClearAll(false);
    onClearAll();
  };

  return (
    <main>
      {/* Editorial Hero Header */}
      <section className="band-primary pt-24 md:pt-32 xl:pt-40 pb-12 md:pb-16 xl:pb-20">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 sm:gap-8">
            <div className="max-w-[50rem]">
              <HeroBlock delay={0.02} y={12}>
                <p className="meta-key mb-4 sm:mb-5">
                  Device History · Up to {MAX_HISTORY_ENTRIES} recent analyses
                </p>
              </HeroBlock>
              <HeroLines
                lines={['Your past analyses']}
                className="type-hero"
                baseDelay={0.06}
              />
              <HeroBlock delay={0.04} y={8}>
                <p className="mt-4 sm:mt-5 type-body text-[var(--band-secondary)] max-w-[44rem]">
                  {HISTORY_PRIVACY_NOTE}
                </p>
              </HeroBlock>
            </div>

            {entries.length > 0 && (
              <HeroBlock delay={0.06} y={8} className="shrink-0">
                {!confirmClearAll ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="w-full sm:w-auto h-12 px-6 rounded-full btn-invert-subtle text-sm sm:text-xs font-medium tracking-[0.03em] inline-flex items-center justify-center whitespace-nowrap cursor-pointer"
                  >
                    Delete all history
                  </button>
                ) : (
                  <div
                    role="alertdialog"
                    aria-label="Confirm deleting all analysis history"
                    className="rounded-[18px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-4 flex flex-col sm:flex-row sm:items-center gap-3"
                  >
                    <p className="text-xs sm:text-sm text-[var(--band-fg)]">
                      Erase all {entries.length}{' '}
                      {entries.length === 1 ? 'entry' : 'entries'} from this browser?
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleConfirmClearAll}
                        className="h-10 px-4 rounded-full bg-red-600 text-white hover:bg-red-700 text-xs font-medium transition-colors cursor-pointer"
                      >
                        Confirm delete all
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(false)}
                        className="h-10 px-4 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)] text-xs text-[var(--band-fg)] hover:opacity-80 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </HeroBlock>
            )}
          </div>
        </div>
      </section>

      {/* History List or Empty State */}
      <section className="band-primary pb-20 md:pb-28 xl:pb-36">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          {isLoading ? (
            <div className="rounded-[24px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-8 sm:p-12">
              <p className="meta-key">Loading saved analyses from this browser…</p>
            </div>
          ) : entries.length === 0 ? (
            <ScrollReveal className="rounded-[24px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-8 md:p-14 xl:p-20">
              <p className="meta-key mb-4">No History Yet</p>
              <h2 className="font-serif-display text-2xl sm:text-4xl text-[var(--band-display)] max-w-[40rem]">
                Completed analyses will appear here automatically.
              </h2>
              <p className="mt-4 type-body text-[var(--band-secondary)] max-w-[42rem]">
                Run any spreadsheet or sample dataset and AutoAnalyst saves the full dashboard on
                this device so you can revisit it anytime without re-uploading.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row sm:flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onStartNewAnalysis}
                  className="w-full sm:w-auto h-12 px-7 rounded-full btn-invert-solid text-sm font-medium inline-flex items-center justify-center cursor-pointer"
                >
                  Analyse a file →
                </button>
                <button
                  type="button"
                  onClick={onExploreSamples}
                  className="w-full sm:w-auto h-12 px-6 rounded-full btn-invert-subtle text-sm font-medium inline-flex items-center justify-center cursor-pointer"
                >
                  Try sample datasets
                </button>
              </div>
            </ScrollReveal>
          ) : (
            <div className="space-y-4">
              {entries.map((entry, idx) => (
                <ScrollReveal key={entry.id} delay={Math.min(idx * 0.04, 0.24)}>
                  <article className="rounded-[22px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-7 transition-colors hover:border-[var(--band-fg)]/25">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                      {/* Clickable entry details area using a semantic button */}
                      <button
                        type="button"
                        onClick={() => onOpenEntry(entry.id)}
                        className="flex-1 min-w-0 text-left group cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--band-muted)]">
                          <span className="tabular-nums">{formatHistoryDate(entry.savedAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{entry.industry}</span>
                          {entry.isSample && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[11px] font-medium text-[var(--band-fg)]">
                              Sample
                            </span>
                          )}
                          {entry.summaryOnly && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[11px] font-medium text-[var(--band-secondary)]">
                              Summary only
                            </span>
                          )}
                        </div>

                        <h2 className="mt-2.5 font-serif-display text-2xl sm:text-3xl text-[var(--band-display)] leading-snug break-words group-hover:underline underline-offset-4">
                          {entry.datasetName.split('_').map((part, i, arr) => (
                            <span key={i}>
                              {part}
                              {i < arr.length - 1 && (
                                <>
                                  _<wbr />
                                </>
                              )}
                            </span>
                          ))}
                        </h2>

                        <p className="mt-2 text-sm sm:text-base text-[var(--band-secondary)] leading-relaxed max-w-[48rem]">
                          {entry.headline}
                        </p>

                        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--band-muted)] tabular-nums">
                          <span>
                            <strong className="font-medium text-[var(--band-fg)]">
                              {formatIndianNumber(entry.rowCount)}
                            </strong>{' '}
                            clean rows
                          </span>
                          <span>
                            <strong className="font-medium text-[var(--band-fg)]">
                              {entry.columnCount}
                            </strong>{' '}
                            columns
                          </span>
                          <span>
                            Data Health{' '}
                            <strong className="font-medium text-[var(--band-fg)]">
                              {entry.healthScore}/100
                            </strong>{' '}
                            ({entry.healthLabel})
                          </span>
                        </div>
                      </button>

                      {/* Action buttons */}
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-[var(--line-hairline)]">
                        <button
                          type="button"
                          onClick={() => onOpenEntry(entry.id)}
                          aria-label={`Open dashboard for ${entry.datasetName}`}
                          className="flex-1 sm:flex-none h-11 px-5 rounded-full btn-invert-solid text-xs font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                        >
                          <span>Open dashboard</span>
                          <span aria-hidden="true">→</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          aria-label={`Delete ${entry.datasetName} from history`}
                          className="h-11 px-4 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)] text-xs font-medium text-[var(--band-secondary)] hover:text-[var(--band-fg)] hover:border-[var(--band-fg)]/40 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                </ScrollReveal>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
