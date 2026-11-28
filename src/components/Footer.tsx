import { useEffect, useRef, useState } from 'react';
import type { NavTarget } from './Header';
import { ScrollReveal } from './MotionPrimitives';

interface FooterProps {
  onNavigate: (target: NavTarget) => void;
  onNavigatePath?: (path: string) => void;
}

function formatLocalClock(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function getTimezoneLabel(): string {
  try {
    const parts = Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts(new Date());
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? 'LOCAL';
  } catch {
    return 'LOCAL';
  }
}

/**
 * Isolated live local clock that only ticks when visible in the viewport,
 * avoiding unnecessary Footer re-renders and main-thread work during initial page load.
 */
function FooterClock() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [clockText, setClockText] = useState<string>(() => formatLocalClock(new Date()));
  const [tzLabel] = useState<string>(() => getTimezoneLabel());

  useEffect(() => {
    const el = containerRef.current;
    let timer: number | null = null;

    const start = () => {
      if (timer !== null) return;
      setClockText(formatLocalClock(new Date()));
      timer = window.setInterval(() => {
        setClockText(formatLocalClock(new Date()));
      }, 1000);
    };

    const stop = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };

    if (typeof IntersectionObserver !== 'undefined' && el) {
      const io = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting) {
            start();
          } else {
            stop();
          }
        },
        { rootMargin: '80px 0px' }
      );
      io.observe(el);
      return () => {
        stop();
        io.disconnect();
      };
    }

    start();
    return stop;
  }, []);

  return (
    <div ref={containerRef} className="md:col-span-4 flex flex-col gap-2">
      <span className="meta-key mb-1">Local Time</span>
      <div className="text-2xl md:text-xl lg:text-2xl xl:text-3xl font-light tracking-[-0.02em] text-[var(--band-display)] tabular-nums whitespace-nowrap">
        {clockText}{' '}
        <span className="text-xs tracking-[0.08em] uppercase text-[var(--band-muted)] ml-1">
          {tzLabel}
        </span>
      </div>
    </div>
  );
}

/**
 * Editorial Footer:
 * - Giant 'autoanalyst' wordmark spanning the container
 * - Live local-time clock updating when visible
 * - © 2026 AutoAnalyst, small text links, and privacy note
 */
export function Footer({ onNavigate, onNavigatePath }: FooterProps) {
  const handlePathLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string, fallback: NavTarget) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (onNavigatePath) {
      onNavigatePath(path);
    } else {
      onNavigate(fallback);
    }
  };

  return (
    <footer className="no-print band-contrast pt-14 md:pt-20 xl:pt-28 pb-8 sm:pb-10 xl:pb-12">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        {/* Top meta row: live clock, quick nav links, privacy statement */}
        <ScrollReveal className="grid grid-cols-1 md:grid-cols-12 gap-8 xl:gap-10 pb-10 md:pb-14 xl:pb-20 border-b border-[var(--line-hairline)]">
          <div className="md:col-span-5 space-y-3">
            <p className="font-serif-display text-2xl sm:text-3xl text-[var(--band-display)]">
              Drop a file. Get answers your manager will love.
            </p>
            <p className="text-sm text-[var(--band-secondary)] max-w-[30rem]">
              Your files are processed on this device and never uploaded to our servers. Made for
              analysts, managers and students.
            </p>
          </div>

          <FooterClock />

          <div className="md:col-span-3 flex flex-col items-start md:items-end gap-2 sm:gap-2.5 text-sm">
            <span className="meta-key mb-1">Navigate</span>
            <div className="flex flex-wrap md:flex-col md:items-end gap-x-5 gap-y-1 xl:gap-y-2 text-[var(--band-secondary)]">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="link-slide min-h-[44px] xl:min-h-0 hover:text-[var(--band-fg)] cursor-pointer"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => onNavigate('analyse')}
                className="link-slide min-h-[44px] xl:min-h-0 hover:text-[var(--band-fg)] cursor-pointer"
              >
                Analyse
              </button>
              <button
                type="button"
                onClick={() => onNavigate('samples')}
                className="link-slide min-h-[44px] xl:min-h-0 hover:text-[var(--band-fg)] cursor-pointer"
              >
                Sample Data
              </button>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="link-slide min-h-[44px] xl:min-h-0 hover:text-[var(--band-fg)] cursor-pointer"
              >
                History
              </button>
              <button
                type="button"
                onClick={() => onNavigate('how-it-works')}
                className="link-slide min-h-[44px] xl:min-h-0 hover:text-[var(--band-fg)] cursor-pointer"
              >
                How It Works
              </button>
              <a
                href="/guides"
                onClick={(e) => handlePathLink(e, '/guides', 'guides')}
                className="link-slide min-h-[44px] xl:min-h-0 inline-flex items-center hover:text-[var(--band-fg)] cursor-pointer"
              >
                Guides
              </a>
              <a
                href="/tools/histogram-maker"
                onClick={(e) => handlePathLink(e, '/tools/histogram-maker', 'tools')}
                className="link-slide min-h-[44px] xl:min-h-0 inline-flex items-center hover:text-[var(--band-fg)] cursor-pointer"
              >
                Free tools
              </a>
              <button
                type="button"
                onClick={() => onNavigate('privacy')}
                className="link-slide min-h-[44px] xl:min-h-0 hover:text-[var(--band-fg)] cursor-pointer"
              >
                Privacy
              </button>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="link-slide min-h-[44px] xl:min-h-0 hover:text-[var(--band-fg)] cursor-pointer"
              >
                Contact
              </button>
            </div>
          </div>
        </ScrollReveal>

        {/* Giant repeated wordmark */}
        <ScrollReveal y={28} className="pt-8 md:pt-12 xl:pt-14 pb-5 xl:pb-6 overflow-hidden">
          <div
            aria-hidden="true"
            className="type-wordmark-giant text-[var(--band-display)] select-none leading-none tracking-[-0.05em] whitespace-nowrap"
          >
            autoanalyst
          </div>
        </ScrollReveal>

        {/* Bottom hairline copyright + maker attribution + privacy note */}
        <div className="pt-5 sm:pt-6 border-t border-[var(--line-hairline)] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 sm:gap-4 text-xs text-[var(--band-muted)]">
          <span>© 2026 AutoAnalyst</span>
          <span>AutoAnalyst is built and maintained by Nilesh Thokale.</span>
          <span>Processed privately in your browser</span>
        </div>
      </div>
    </footer>
  );
}
