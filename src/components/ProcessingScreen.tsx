import { motion } from 'motion/react';
import { formatIndianNumber } from '../engine/formatters';
import type { AnalysisProgress } from '../engine/types';
import { LIVE_PROGRESS_ROW_THRESHOLD } from '../engine/uploadLimits';
import { EDITORIAL_EASE, HeroBlock, HeroLines } from './MotionPrimitives';

export const PROCESSING_STAGES = [
  { id: 'convert', label: 'Converting file', detail: 'Parsing rows in chunks and building clean table structure' },
  { id: 'columns', label: 'Reading columns', detail: 'Classifying Discrete, Continuous, Nominal, Ordinal & Date types' },
  { id: 'clean', label: 'Cleaning data', detail: 'Removing duplicates, unifying dd/mm/yyyy dates & ₹ amounts' },
  { id: 'calc', label: 'Calculating', detail: 'Computing exact full-file totals, averages, period comparisons & health score' },
  { id: 'patterns', label: 'Finding patterns', detail: 'Checking category dominance, group gaps, trends & spike days' },
  { id: 'insights', label: 'Writing insights', detail: 'Drafting plain-language manager answers and visual charts' },
] as const;

interface ProcessingScreenProps {
  fileName: string;
  activeStageIndex: number; // 0 to 5
  progress?: AnalysisProgress | null;
}

export function ProcessingScreen({
  fileName,
  activeStageIndex,
  progress = null,
}: ProcessingScreenProps) {
  const stageFallbackPct = Math.min(
    100,
    Math.round(((activeStageIndex + 1) / PROCESSING_STAGES.length) * 100)
  );
  const progressPct = progress ? Math.max(4, Math.min(100, progress.percent)) : stageFallbackPct;

  const showLiveRowCount =
    progress !== null &&
    (progress.processedRows >= LIVE_PROGRESS_ROW_THRESHOLD ||
      (progress.totalRows !== undefined && progress.totalRows >= LIVE_PROGRESS_ROW_THRESHOLD));

  const liveRowLabel = showLiveRowCount && progress
    ? progress.totalRows !== undefined && progress.totalRows >= progress.processedRows
      ? `Analysing… ${formatIndianNumber(progress.processedRows)} of ${formatIndianNumber(progress.totalRows)} rows`
      : `Analysing… ${formatIndianNumber(progress.processedRows)} rows`
    : null;

  return (
    <main>
      <section className="band-primary pt-24 md:pt-32 xl:pt-40 pb-16 md:pb-24 xl:pb-32">
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="rounded-[24px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 md:p-10 xl:p-14">
            <HeroBlock delay={0.02} y={12}>
              <p className="meta-key">Analysing in your browser</p>
            </HeroBlock>

            <div className="mt-4 sm:mt-5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 sm:gap-6">
              <div className="min-w-0 max-w-[40rem]">
                <HeroLines
                  lines={[fileName]}
                  className="type-section break-all sm:break-words"
                  baseDelay={0.06}
                />
                {liveRowLabel && (
                  <p
                    role="status"
                    aria-live="polite"
                    data-testid="live-row-progress"
                    className="mt-3 text-sm sm:text-base font-medium text-[var(--band-fg)] tabular-nums"
                  >
                    {liveRowLabel}
                  </p>
                )}
              </div>
              <HeroBlock delay={0.14} y={12} className="shrink-0">
                <span className="font-serif-display text-4xl sm:text-6xl text-[var(--band-display)] tabular-nums">
                  {progressPct}%
                </span>
              </HeroBlock>
            </div>

            {/* Smooth rounded aurora-tinted progress bar */}
            <HeroBlock delay={0.2} y={12}>
              <div
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Analysis progress"
                className="mt-8 sm:mt-10 h-2 w-full rounded-full bg-[var(--band-chart-track)] overflow-hidden"
              >
                <motion.div
                  className="h-full rounded-full"
                  style={{
                    background:
                      'linear-gradient(90deg, var(--band-chart-primary) 0%, var(--band-chart-tertiary) 55%, var(--band-chart-secondary) 100%)',
                  }}
                  initial={{ width: '8%' }}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
                />
              </div>
            </HeroBlock>

            {/* Sequential stages */}
            <ol className="mt-8 sm:mt-12 space-y-2" aria-label="Analysis stages">
              {PROCESSING_STAGES.map((stage, index) => {
                const isDone = index < activeStageIndex;
                const isCurrent = index === activeStageIndex;

                return (
                  <motion.li
                    key={stage.id}
                    initial={{ opacity: 0.35, y: 8 }}
                    animate={{
                      opacity: isDone || isCurrent ? 1 : 0.38,
                      y: 0,
                    }}
                    transition={{ duration: 0.38, delay: index * 0.03, ease: EDITORIAL_EASE }}
                    className={`flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 sm:gap-3 px-4 sm:px-6 py-3.5 sm:py-4 rounded-[12px] transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      isCurrent
                        ? 'bg-[var(--band-bg)] border border-[var(--line-hairline)]'
                        : 'border border-transparent'
                    }`}
                  >
                    <div className="flex items-baseline gap-4 sm:gap-6 min-w-0">
                      <span className="meta-key tabular-nums shrink-0">0{index + 1}</span>
                      <div className="min-w-0">
                        <div className="text-base sm:text-lg text-[var(--band-fg)]">
                          {stage.label}
                        </div>
                        <div className="text-sm sm:text-xs text-[var(--band-muted)] mt-1">
                          {isCurrent && progress?.phase ? progress.phase : stage.detail}
                        </div>
                      </div>
                    </div>

                    <span className="meta-key shrink-0 pl-8 sm:pl-6">
                      {isDone ? 'Done' : isCurrent ? 'Running' : 'Queued'}
                    </span>
                  </motion.li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>
    </main>
  );
}
