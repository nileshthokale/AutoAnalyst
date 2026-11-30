import { useEffect, useRef, useState } from 'react';

interface AuroraHeroProps {
  introText?: string;
  scrollLabel: string;
  onScrollCue: () => void;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  /** Optional subtle entrance offset for wordmark letter motion (never delays first paint) */
  animateDelay?: number;
}

const WORDMARK_LETTERS = 'autoanalyst'.split('');

/**
 * Full-viewport (100vh) iridescent Aurora Hero:
 * - Renders hero headline (single semantic H1) and giant 'autoanalyst' wordmark immediately at opacity: 1
 *   so Largest Contentful Paint fires on the hero itself without waiting for a fade-in.
 * - Uses pure CSS letter-rise motion (zero motion/react cost in initial bundle).
 * - Pauses continuous aurora gradient keyframes when scrolled out of viewport for 60fps scroll.
 * - Reserves explicit min-height on wordmark container so CLS stays 0.
 */
export function AuroraHero({
  introText = 'Drop a file. Get answers your manager will love.',
  scrollLabel,
  onScrollCue,
  secondaryAction,
  animateDelay = 0.04,
}: AuroraHeroProps) {
  const baseDelay = Math.min(animateDelay, 0.2);
  const heroRef = useRef<HTMLElement | null>(null);
  const [isOffscreen, setIsOffscreen] = useState(false);

  useEffect(() => {
    const node = heroRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = Boolean(entries[0]?.isIntersecting);
        setIsOffscreen(!visible);
      },
      { rootMargin: '80px 0px' }
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);

  return (
    <section
      ref={heroRef}
      aria-label="AutoAnalyst introduction"
      className={`aurora-hero ${isOffscreen ? 'aurora-hero--paused' : ''} min-h-[100svh] flex flex-col justify-between px-4 sm:px-8 lg:px-10 pt-24 sm:pt-28 pb-6 sm:pb-9`}
    >
      {/* Top Row: Top-right intro line (single semantic H1 on landing page) */}
      <div className="relative z-10 w-full max-w-[1520px] mx-auto flex flex-col sm:flex-row sm:items-start justify-end">
        <div className="max-w-[26rem] sm:text-right">
          <h1 className="text-xl sm:text-2xl font-light leading-[1.32] tracking-[-0.015em] text-[#111114] dark:text-[#F7F3EA]">
            {introText}
            <span className="sr-only">
              {' '}— AutoAnalyst free online data analysis tool to analyze CSV and Excel
              automatically
            </span>
          </h1>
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
        </div>
      </div>

      {/* Bottom Anchor: Giant wordmark painted immediately (LCP candidate) + clear scroll cue */}
      <div className="relative z-10 w-full max-w-[1520px] mx-auto pt-8">
        <div className="w-full overflow-hidden min-h-[3.1rem] sm:min-h-[8.5rem] xl:min-h-[12.5rem] flex items-end">
          <p
            aria-hidden="true"
            className="type-wordmark-hero text-[#111114] dark:text-[#F7F3EA] select-none inline-flex w-max items-baseline whitespace-nowrap pb-[0.04em] m-0"
          >
            {WORDMARK_LETTERS.map((ch, idx) => (
              <span
                key={`${ch}-${idx}`}
                style={{ animationDelay: `${(baseDelay + idx * 0.022).toFixed(3)}s` }}
                className="inline-block animate-hero-letter"
              >
                {ch}
              </span>
            ))}
          </p>
        </div>

        <div className="mt-4 sm:mt-6 pt-4 sm:pt-5 border-t border-[#111114]/15 dark:border-[#F7F3EA]/18 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 sm:gap-4">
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
        </div>
      </div>
    </section>
  );
}
