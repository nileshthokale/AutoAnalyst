import { useEffect, useState } from 'react';
import type { NavTarget } from './Header';
import { ScrollReveal } from './MotionPrimitives';

interface FooterProps {
  isLocalMode: boolean;
  modeOverride: 'local' | 'live' | null;
  onNavigate: (target: NavTarget) => void;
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
 * Editorial reference Footer modelled on matteosrr.webflow.io:
 * - Giant 'autoanalyst' wordmark spanning the container
 * - Live local-time clock updating every second
 * - © 2026 AutoAnalyst, small text links, privacy note, and developer local-mode preview link
 */
export function Footer({ isLocalMode, modeOverride, onNavigate }: FooterProps) {
  const [clockText, setClockText] = useState<string>(() => formatLocalClock(new Date()));
  const [tzLabel] = useState<string>(() => getTimezoneLabel());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockText(formatLocalClock(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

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
              Your files are processed on this device and are not stored. Made for analysts,
              managers and students.
            </p>
          </div>

          <div className="md:col-span-4 flex flex-col gap-2">
            <span className="meta-key mb-1">Local Time</span>
            <div className="text-2xl md:text-xl lg:text-2xl xl:text-3xl font-light tracking-[-0.02em] text-[var(--band-display)] tabular-nums whitespace-nowrap">
              {clockText}{' '}
              <span className="text-xs tracking-[0.08em] uppercase text-[var(--band-muted)] ml-1">
                {tzLabel}
              </span>
            </div>
          </div>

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
                onClick={() => onNavigate('how-it-works')}
                className="link-slide min-h-[44px] xl:min-h-0 hover:text-[var(--band-fg)] cursor-pointer"
              >
                How It Works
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

        {/* Bottom hairline copyright + developer local preview link */}
        <div className="pt-5 sm:pt-6 border-t border-[var(--line-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 text-xs text-[var(--band-muted)]">
          <span>© 2026 AutoAnalyst</span>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <span>Processed privately in your browser</span>
            {!isLocalMode ? (
              <a
                href="?mode=local"
                className="link-slide min-h-[44px] xl:min-h-0 text-[var(--band-secondary)] hover:text-[var(--band-fg)] whitespace-nowrap"
              >
                Preview local version
              </a>
            ) : modeOverride === 'local' ? (
              <a
                href="?mode=live"
                className="link-slide min-h-[44px] xl:min-h-0 text-[var(--band-secondary)] hover:text-[var(--band-fg)] whitespace-nowrap"
              >
                Back to live version
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </footer>
  );
}
