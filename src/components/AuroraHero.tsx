import { useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { EDITORIAL_EASE } from './MotionPrimitives';

interface AuroraHeroProps {
  introText?: string;
  scrollLabel: string;
  onScrollCue: () => void;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  /** Delay letter entrance slightly when the initial preloader is active */
  animateDelay?: number;
}

const WORDMARK_LETTERS = 'autoanalyst'.split('');

/**
 * Full-viewport (100vh) iridescent Aurora Hero modelled on matteosrr.webflow.io:
 * - Soft pastel swirls of cyan, pink, lavender, and pale yellow (deeper/dimmer in dark theme)
 * - Top-right intro line: 'Drop a file. Get answers your manager will love.'
 * - Bottom-anchored GIANT lowercase 'autoanalyst' at ~25–30% viewport height spanning ~85–90% width,
 *   letters animating in one by one on load
 * - Clear scroll cue at the bottom leading directly into the upload/workspace panel
 */
export function AuroraHero({
  introText = 'Drop a file. Get answers your manager will love.',
  scrollLabel,
  onScrollCue,
  secondaryAction,
  animateDelay = 0.08,
}: AuroraHeroProps) {
  const prefersReduced = useReducedMotion();
  const initialDelayRef = useRef(animateDelay);
  const baseDelay = initialDelayRef.current;

  return (
    <section
      aria-label="AutoAnalyst introduction"
      className="aurora-hero min-h-[100svh] flex flex-col justify-between px-4 sm:px-8 lg:px-10 pt-24 sm:pt-28 pb-6 sm:pb-9"
    >
      {/* Top Row: Top-right intro line (with deliberate open space on left) */}
      <div className="relative z-10 w-full max-w-[1520px] mx-auto flex flex-col sm:flex-row sm:items-start justify-end">
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : { duration: 0.65, delay: baseDelay + 0.12, ease: EDITORIAL_EASE }
          }
          className="max-w-[26rem] sm:text-right"
        >
          <p className="text-xl sm:text-2xl font-light leading-[1.32] tracking-[-0.015em] text-[#111114] dark:text-[#F7F3EA]">
            {introText}
          </p>
          <p className="mt-3 text-sm text-[#111114]/70 dark:text-[#F7F3EA]/70">
            CSV, Excel, JSON &amp; XML · Cleaned and analysed right on your device
          </p>

          {secondaryAction && (
            <div className="mt-5 flex sm:justify-end">
              <button
                type="button"
                onClick={secondaryAction.onClick}
                className="h-11 xl:h-10 px-5 rounded-full nav-pill-glass text-xs tracking-[0.04em] hover:opacity-85 transition-opacity whitespace-nowrap cursor-pointer"
              >
                {secondaryAction.label}
              </button>
            </div>
          )}
        </motion.div>
      </div>

      {/* Bottom Anchor: Giant wordmark (25–27% ascender height, ~87% width) + clear scroll cue */}
      <div className="relative z-10 w-full max-w-[1520px] mx-auto pt-8">
        <div className="w-full overflow-hidden">
          <h1
            aria-label="AutoAnalyst"
            className="type-wordmark-hero text-[#111114] dark:text-[#F7F3EA] select-none inline-flex w-max items-baseline whitespace-nowrap pb-[0.04em]"
          >
            {WORDMARK_LETTERS.map((ch, idx) => (
              <motion.span
                key={`${ch}-${idx}`}
                initial={prefersReduced ? false : { y: '108%', opacity: 0 }}
                animate={{ y: '0%', opacity: 1 }}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : {
                        duration: 0.68,
                        delay: baseDelay + idx * 0.036,
                        ease: EDITORIAL_EASE,
                      }
                }
                className="inline-block"
              >
                {ch}
              </motion.span>
            ))}
          </h1>
        </div>

        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : { duration: 0.55, delay: baseDelay + 0.45, ease: EDITORIAL_EASE }
          }
          className="mt-4 sm:mt-6 pt-4 sm:pt-5 border-t border-[#111114]/15 dark:border-[#F7F3EA]/18 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 sm:gap-4"
        >
          <span className="text-xs tracking-[0.08em] uppercase text-[#111114]/70 dark:text-[#F7F3EA]/70">
            Automated Data Analysis · Zero Setup
          </span>

          <button
            type="button"
            onClick={onScrollCue}
            className="group inline-flex items-center justify-between sm:justify-center gap-2.5 h-11 xl:h-10 w-full sm:w-auto px-5 rounded-full nav-pill-solid text-xs tracking-[0.04em] whitespace-nowrap cursor-pointer"
          >
            <span>{scrollLabel}</span>
            <span
              aria-hidden="true"
              className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-0.5"
            >
              ↓
            </span>
          </button>
        </motion.div>
      </div>
    </section>
  );
}
