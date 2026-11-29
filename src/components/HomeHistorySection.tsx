import { formatIndianNumber } from '../engine/formatters';
import {
  formatHistoryDate,
  HISTORY_PRIVACY_NOTE,
} from '../engine/historyStore';
import type { HistoryEntrySummary } from '../engine/historyStore';
import { ScrollReveal } from './MotionPrimitives';

interface HomeHistorySectionProps {
  entries: HistoryEntrySummary[];
  onOpenEntry: (id: string) => void;
  onDeleteEntry: (id: string) => void;
  onOpenHistoryPage: () => void;
}

/**
 * Lightweight Recent History section rendered on the Home page only when past
 * analyses exist in this browser's IndexedDB.
 */
export function HomeHistorySection({
  entries,
  onOpenEntry,
  onDeleteEntry,
  onOpenHistoryPage,
}: HomeHistorySectionProps) {
  if (entries.length === 0) return null;

  const visibleEntries = entries.slice(0, 6);

  return (
    <section
      id="section-history"
      aria-labelledby="home-history-heading"
      className="band-primary py-16 md:py-24 lg:py-28 xl:py-36 scroll-mt-16"
    >
      <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <ScrollReveal>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-8">
            <div className="max-w-[50rem]">
              <p className="meta-key mb-4 sm:mb-5">
                Recent History · {entries.length} {entries.length === 1 ? 'analysis' : 'analyses'} on
                this device
              </p>
              <h2 id="home-history-heading" className="type-section">
                Pick up where you left off.
              </h2>
              <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[var(--band-secondary)] max-w-[44rem]">
                {HISTORY_PRIVACY_NOTE}
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenHistoryPage}
              className="w-full sm:w-auto h-12 px-6 rounded-full btn-invert-subtle text-sm sm:text-xs font-medium tracking-[0.03em] inline-flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open full History ({entries.length}) →
            </button>
          </div>
        </ScrollReveal>

        <div className="mt-8 md:mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 items-stretch">
          {visibleEntries.map((entry, idx) => (
            <ScrollReveal key={entry.id} delay={Math.min(idx * 0.05, 0.2)} className="flex">
              <article className="w-full rounded-[22px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-6 flex flex-col justify-between gap-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="meta-key text-[var(--band-muted)] tabular-nums">
                        {formatHistoryDate(entry.savedAt)}
                      </span>
                      {entry.isSample && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[11px] font-medium text-[var(--band-fg)]">
                          Sample
                        </span>
                      )}
                      {entry.summaryOnly && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[11px] text-[var(--band-secondary)]">
                          Summary only
                        </span>
                      )}
                      {entry.detailSampled && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[11px] text-[var(--band-secondary)] tabular-nums">
                          Mobile detail sampled
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-medium tabular-nums text-[var(--band-fg)] shrink-0">
                      {entry.healthScore}/100
                    </span>
                  </div>

                  <h3 className="mt-3 font-serif-display text-xl sm:text-2xl text-[var(--band-display)] leading-snug break-words">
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
                  </h3>

                  <p className="mt-2.5 text-sm text-[var(--band-secondary)] leading-relaxed line-clamp-2">
                    {entry.headline}
                  </p>
                </div>

                <div className="pt-4 border-t border-[var(--line-hairline)] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[var(--band-muted)] tabular-nums">
                    {formatIndianNumber(entry.rowCount)} rows · {entry.columnCount} cols
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label={`Delete ${entry.datasetName} from history`}
                      className="min-h-[38px] px-3 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)] text-xs text-[var(--band-secondary)] hover:text-[var(--band-fg)] hover:border-[var(--band-fg)]/40 transition-colors cursor-pointer"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenEntry(entry.id)}
                      aria-label={`Open saved dashboard for ${entry.datasetName}`}
                      className="min-h-[38px] px-4 rounded-full btn-invert-solid text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Open</span>
                      <span aria-hidden="true">→</span>
                    </button>
                  </div>
                </div>
              </article>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
