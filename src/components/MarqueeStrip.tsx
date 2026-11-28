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
 * - Defers startup until browser idle / post-first-paint to protect initial TBT
 * - Only ticks requestAnimationFrame while intersecting the viewport
 * - Reserves explicit min-height so CLS remains 0
 * - Stops when prefers-reduced-motion: reduce is active
 */
export function MarqueeStrip({ className = '' }: MarqueeStripProps) {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const firstSeqRef = useRef<HTMLDivElement | null>(null);
  const offsetRef = useRef<number>(0);
  const seqWidthRef = useRef<number>(0);
  const isHoveredRef = useRef<boolean>(false);
  const isInViewRef = useRef<boolean>(false);

  // Sync with live OS/browser prefers-reduced-motion changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReduced(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Defer marquee measurement + rAF until idle and run only while visible in viewport
  useEffect(() => {
    if (prefersReduced) {
      if (trackRef.current) {
        trackRef.current.style.transform = 'translate3d(0px, 0, 0)';
      }
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let ro: ResizeObserver | null = null;
    let io: IntersectionObserver | null = null;
    let lastNow = 0;

    const measure = () => {
      if (firstSeqRef.current) {
        const w = firstSeqRef.current.getBoundingClientRect().width;
        if (w > 0) seqWidthRef.current = w;
      }
    };

    const tick = (now: number) => {
      if (cancelled || !isInViewRef.current) {
        rafId = 0;
        return;
      }
      if (lastNow === 0) lastNow = now;
      const dtSec = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;

      if (dtSec > 0 && !isHoveredRef.current) {
        const seqW = seqWidthRef.current || firstSeqRef.current?.getBoundingClientRect().width || 0;
        if (seqW > 0) {
          seqWidthRef.current = seqW;
          offsetRef.current = (offsetRef.current + MARQUEE_SPEED_PX_PER_SEC * dtSec) % seqW;
          if (trackRef.current) {
            trackRef.current.style.transform = `translate3d(-${offsetRef.current.toFixed(2)}px, 0, 0)`;
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (cancelled || rafId !== 0 || !isInViewRef.current) return;
      lastNow = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const setup = () => {
      if (cancelled) return;
      measure();

      if (typeof ResizeObserver !== 'undefined' && firstSeqRef.current) {
        ro = new ResizeObserver(measure);
        ro.observe(firstSeqRef.current);
      }

      if (typeof document !== 'undefined' && document.fonts?.ready) {
        document.fonts.ready.then(measure).catch(() => {});
      }

      if (typeof IntersectionObserver !== 'undefined' && containerRef.current) {
        io = new IntersectionObserver(
          (entries) => {
            const visible = Boolean(entries[0]?.isIntersecting);
            isInViewRef.current = visible;
            if (visible) {
              measure();
              startLoop();
            } else {
              stopLoop();
            }
          },
          { rootMargin: '120px 0px' }
        );
        io.observe(containerRef.current);
      } else {
        isInViewRef.current = true;
        startLoop();
      }
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    let idleId: number | null = null;
    let timeoutId: number | null = null;

    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(setup, { timeout: 650 });
    } else {
      timeoutId = window.setTimeout(setup, 450);
    }

    return () => {
      cancelled = true;
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      stopLoop();
      ro?.disconnect();
      io?.disconnect();
    };
  }, [prefersReduced]);

  if (prefersReduced) {
    return (
      <div
        aria-label="Analytics questions and supported industries"
        className={`no-print border-y border-[var(--line-hairline)] bg-[var(--band-bg)] py-5 sm:py-6 min-h-[68px] sm:min-h-[84px] flex items-center overflow-hidden ${className}`}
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
      ref={containerRef}
      aria-label="Analytics questions and supported industries"
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse') isHoveredRef.current = true;
      }}
      onPointerLeave={() => {
        isHoveredRef.current = false;
      }}
      className={`no-print marquee-container overflow-hidden border-y border-[var(--line-hairline)] bg-[var(--band-bg)] py-5 sm:py-7 min-h-[68px] sm:min-h-[84px] flex items-center ${className}`}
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
