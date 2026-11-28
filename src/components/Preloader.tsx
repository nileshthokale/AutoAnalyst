import { useEffect, useState } from 'react';

interface PreloaderProps {
  onComplete: () => void;
}

const LETTERS = 'autoanalyst'.split('');

/**
 * Brief (~600ms total) editorial preloader shown on first Home load only.
 * Uses pure CSS animations (zero motion/react bundle cost).
 * The hero content renders immediately underneath so First Contentful Paint and
 * Largest Contentful Paint are never blocked. Skipped when prefers-reduced-motion is active.
 */
export function Preloader({ onComplete }: PreloaderProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      onComplete();
      return;
    }

    const dismissTimer = window.setTimeout(() => {
      setExiting(true);
    }, 360);

    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, 600);

    return () => {
      window.clearTimeout(dismissTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      role="presentation"
      aria-hidden="true"
      className={`fixed inset-0 z-50 bg-[#0A0A0D] text-[#F7F3EA] flex flex-col items-center justify-center px-6 select-none pointer-events-none transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
        exiting ? '-translate-y-full opacity-90' : 'translate-y-0 opacity-100'
      }`}
    >
      <div className="flex flex-col items-center max-w-full">
        <div className="flex items-baseline overflow-hidden pb-1 text-3xl sm:text-6xl font-light tracking-[-0.04em] whitespace-nowrap max-w-full">
          {LETTERS.map((ch, idx) => (
            <span
              key={`${ch}-${idx}`}
              style={{ animationDelay: `${(0.01 + idx * 0.016).toFixed(3)}s` }}
              className="inline-block animate-preloader-letter"
            >
              {ch}
            </span>
          ))}
        </div>

        <div className="mt-6 w-44 sm:w-56 h-[2px] bg-white/15 rounded-full overflow-hidden">
          <div className="h-full w-full bg-[#F7F3EA] animate-preloader-bar" />
        </div>
      </div>
    </div>
  );
}
