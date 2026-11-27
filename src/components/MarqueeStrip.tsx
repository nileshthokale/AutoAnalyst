import { useEffect, useRef, useState } from 'react';

interface MarqueeStripProps {
  className?: string;
}

const ITEMS: { text: string; serif?: boolean }[] = [
  { text: 'What happened?', serif: true },
  { text: 'Why did it happen?', serif: true },
  { text: 'E-commerce' },
  { text: 'Banking' },
  { text: 'Food Delivery' },
  { text: 'Healthcare' },
  { text: 'Marketing' },
  { text: 'HR' },
];

/** Calm, clearly visible autonomous scroll speed in pixels per second */
const MARQUEE_SPEED_PX_PER_SEC = 62;

function MarqueeSequence({ suffix, hidden }: { suffix: string; hidden?: boolean }) {
  return (
    <div
      aria-hidden={hidden || undefined}
      className="flex items-center shrink-0 min-w-max"
    >
      {ITEMS.map((item, idx) => (
        <span key={`${suffix}-${idx}`} className="inline-flex items-center shrink-0">
          <span
            className={
              item.serif
                ? 'font-serif-display italic text-xl sm:text-3xl text-[var(--band-display)] px-4 sm:px-8 whitespace-nowrap'
                : 'text-lg sm:text-2xl font-light tracking-[-0.02em] text-[var(--band-secondary)] px-4 sm:px-8 whitespace-nowrap'
            }
          >
            {item.text}
          </span>
          <span
            aria-hidden="true"
            className="text-sm text-[var(--band-muted)] select-none"
          >
            •
          </span>
        </span>
      ))}
    </div>
  );
}

/**
 * Autonomous slowly-scrolling editorial marquee strip (~62px/s):
 * - Seamless loop across duplicated sequences driven by requestAnimationFrame
 * - Pauses cleanly on intentional pointer hover and resumes on leave
 * - Stops ONLY when the user genuinely has prefers-reduced-motion: reduce enabled
 */
export function MarqueeStrip({ className = '' }: MarqueeStripProps) {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const trackRef = useRef<HTMLDivElement | null>(null);
  const firstSeqRef = useRef<HTMLDivElement | null>(null);
  const offsetRef = useRef<number>(0);
  const seqWidthRef = useRef<number>(0);
  const isHoveredRef = useRef<boolean>(false);

  // Sync with live OS/browser prefers-reduced-motion changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReduced(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Measure one sequence width and drive continuous smooth transform loop
  useEffect(() => {
    if (prefersReduced) {
      if (trackRef.current) {
        trackRef.current.style.transform = 'translate3d(0px, 0, 0)';
      }
      return;
    }

    const measure = () => {
      if (firstSeqRef.current) {
        const w = firstSeqRef.current.getBoundingClientRect().width;
        if (w > 0) seqWidthRef.current = w;
      }
    };

    measure();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && firstSeqRef.current) {
      ro = new ResizeObserver(measure);
      ro.observe(firstSeqRef.current);
    }

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(measure).catch(() => {});
    }

    let rafId = 0;
    let lastNow = performance.now();

    const advance = () => {
      const now = performance.now();
      const dtSec = Math.min(2, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;

      if (dtSec <= 0 || isHoveredRef.current) return;

      const seqW = seqWidthRef.current || firstSeqRef.current?.getBoundingClientRect().width || 0;
      if (seqW <= 0) return;

      seqWidthRef.current = seqW;
      offsetRef.current = (offsetRef.current + MARQUEE_SPEED_PX_PER_SEC * dtSec) % seqW;
      if (trackRef.current) {
        trackRef.current.style.transform = `translate3d(-${offsetRef.current.toFixed(2)}px, 0, 0)`;
      }
    };

    const tick = () => {
      advance();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    // Heartbeat fallback ensures smooth ~62px/s progress even if rAF is throttled
    const fallbackTimer = window.setInterval(advance, 120);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(fallbackTimer);
      ro?.disconnect();
    };
  }, [prefersReduced]);

  if (prefersReduced) {
    return (
      <div
        aria-label="Analytics questions and supported industries"
        className={`no-print border-y border-[var(--line-hairline)] bg-[var(--band-bg)] py-5 sm:py-6 overflow-hidden ${className}`}
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-10 flex flex-wrap items-center justify-center gap-y-2">
          {ITEMS.map((item, idx) => (
            <span key={`static-${idx}`} className="inline-flex items-center">
              <span
                className={
                  item.serif
                    ? 'font-serif-display italic text-xl sm:text-3xl text-[var(--band-display)] px-3 sm:px-6'
                    : 'text-lg sm:text-2xl font-light tracking-[-0.02em] text-[var(--band-secondary)] px-3 sm:px-6'
                }
              >
                {item.text}
              </span>
              {idx < ITEMS.length - 1 && (
                <span aria-hidden="true" className="text-sm text-[var(--band-muted)] select-none">
                  •
                </span>
              )}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      aria-label="Analytics questions and supported industries"
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse') isHoveredRef.current = true;
      }}
      onPointerLeave={() => {
        isHoveredRef.current = false;
      }}
      className={`no-print marquee-container overflow-hidden border-y border-[var(--line-hairline)] bg-[var(--band-bg)] py-5 sm:py-7 ${className}`}
    >
      <div ref={trackRef} className="marquee-track" data-marquee-track="true">
        <div ref={firstSeqRef} className="shrink-0 flex items-center">
          <MarqueeSequence suffix="a" />
        </div>
        <MarqueeSequence suffix="b" hidden />
        <MarqueeSequence suffix="c" hidden />
      </div>
    </div>
  );
}
