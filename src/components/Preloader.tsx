import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { EDITORIAL_EASE } from './MotionPrimitives';

interface PreloaderProps {
  onComplete: () => void;
}

const LETTERS = 'autoanalyst'.split('');

/**
 * Short (~1 second) matteosrr-style black preloader shown on first Home load only.
 * Letters of 'autoanalyst' rise in sequence with a slim progress bar, then reveal the Aurora hero.
 * Skipped immediately when prefers-reduced-motion is active.
 */
export function Preloader({ onComplete }: PreloaderProps) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setVisible(false);
      onComplete();
      return;
    }

    const dismissTimer = window.setTimeout(() => {
      setVisible(false);
    }, 950);

    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, 1350);

    return () => {
      window.clearTimeout(dismissTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="presentation"
          aria-hidden="true"
          initial={{ y: 0, opacity: 1 }}
          exit={{ y: '-100%', opacity: 0.95 }}
          transition={{ duration: 0.45, ease: EDITORIAL_EASE }}
          className="fixed inset-0 z-50 bg-[#0A0A0D] text-[#F7F3EA] flex flex-col items-center justify-center px-6 select-none"
        >
          <div className="flex flex-col items-center max-w-full">
            <div className="flex items-baseline overflow-hidden pb-1 text-3xl sm:text-6xl font-light tracking-[-0.04em] whitespace-nowrap max-w-full">
              {LETTERS.map((ch, idx) => (
                <motion.span
                  key={`${ch}-${idx}`}
                  initial={{ y: '115%', opacity: 0 }}
                  animate={{ y: '0%', opacity: 1 }}
                  transition={{
                    duration: 0.42,
                    delay: 0.04 + idx * 0.032,
                    ease: EDITORIAL_EASE,
                  }}
                  className="inline-block"
                >
                  {ch}
                </motion.span>
              ))}
            </div>

            <div className="mt-6 w-44 sm:w-56 h-[2px] bg-white/15 rounded-full overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.85, ease: EDITORIAL_EASE }}
                style={{ transformOrigin: 'left center' }}
                className="h-full w-full bg-[#F7F3EA]"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
