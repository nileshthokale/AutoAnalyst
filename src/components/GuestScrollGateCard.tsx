import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { DashboardStyle } from '../engine/dashboardPrefs';

interface GuestScrollGateCardProps {
  style: DashboardStyle;
  onSignIn: (method: 'google' | 'email') => void;
  /** Optional band background wrapper class for section-based layouts */
  bandClass?: 'band-primary' | 'band-contrast';
  /** Set true when already rendered inside a padded container (Compact / Present) */
  inline?: boolean;
}

export function GuestScrollGateCard({
  style,
  onSignIn,
  bandClass = 'band-primary',
  inline = false,
}: GuestScrollGateCardProps) {
  const isPresent = style === 'present';
  const isCompact = style === 'compact';

  const cardSurfaceClass = isPresent
    ? 'rounded-[22px] bg-[#181820] border border-[#F7F3EA]/18 p-6 sm:p-10 text-[#F7F3EA]'
    : isCompact
      ? 'rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-7'
      : style === 'analyst'
        ? 'rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 sm:p-9 md:p-10'
        : 'rounded-[24px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 sm:p-10 md:p-12';

  const headingClass = isPresent
    ? 'font-serif-display text-2xl sm:text-4xl text-[#F7F3EA] leading-[1.12] tracking-[-0.02em]'
    : isCompact
      ? 'font-serif-display text-2xl sm:text-3xl text-[var(--band-display)] leading-[1.15] tracking-[-0.015em]'
      : 'font-serif-display text-2xl sm:text-4xl text-[var(--band-display)] leading-[1.12] tracking-[-0.02em]';

  const bodyClass = isPresent
    ? 'mt-3 text-sm sm:text-base text-[#C5C0B5] leading-relaxed max-w-[38rem] mx-auto'
    : 'mt-3 text-sm sm:text-base text-[var(--band-secondary)] leading-relaxed max-w-[38rem] mx-auto';

  const googleBtnClass = isPresent
    ? 'w-full sm:w-auto min-h-[48px] px-6 rounded-full bg-[#F7F3EA] text-[#111114] text-sm font-medium inline-flex items-center justify-center gap-2.5 hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap'
    : 'w-full sm:w-auto min-h-[48px] px-6 rounded-full btn-invert-solid text-sm font-medium inline-flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap';

  const emailBtnClass = isPresent
    ? 'w-full sm:w-auto min-h-[48px] px-6 rounded-full bg-[#24242F] border border-[#F7F3EA]/20 text-[#F7F3EA] text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#2E2E3B] transition-colors cursor-pointer whitespace-nowrap'
    : 'w-full sm:w-auto min-h-[48px] px-6 rounded-full btn-invert-subtle text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap';

  const finePrintClass = isPresent
    ? 'mt-4 text-xs text-[#9E9990] leading-relaxed'
    : 'mt-4 text-xs text-[var(--band-muted)] leading-relaxed';

  const cardNode = (
    <div
      id="guest-scroll-gate"
      data-testid="guest-scroll-gate-card"
      data-gate-style={style}
      className={`no-print ${cardSurfaceClass}`}
    >
      <div className="max-w-[42rem] mx-auto text-center">
        <h2 className={headingClass}>Sign in to view more</h2>

        <p className={bodyClass}>
          You are seeing the top half of this analysis. Sign in free to unlock the full dashboard —
          all charts, insights and the column explorer.
        </p>

        <div className="mt-6 sm:mt-7 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
          <button
            type="button"
            data-testid="gate-google-btn"
            onClick={() => onSignIn('google')}
            className={googleBtnClass}
          >
            <svg
              className="w-4 h-4 shrink-0"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                fill="currentColor"
                d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65zM12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.4v3.1A12 12 0 0 0 12 24zM5.39 14.33a7.2 7.2 0 0 1 0-4.66V6.57H1.4a12 12 0 0 0 0 10.86l3.99-3.1zM12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.4 6.57l3.99 3.1A7.17 7.17 0 0 1 12 4.75z"
              />
            </svg>
            <span>Sign in with Google</span>
          </button>

          <button
            type="button"
            data-testid="gate-email-btn"
            onClick={() => onSignIn('email')}
            className={emailBtnClass}
          >
            <svg
              className="w-4 h-4 shrink-0"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="2" y="4" width="20" height="16" rx="2.5" />
              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
            </svg>
            <span>Sign in with email</span>
          </button>
        </div>

        <p className={finePrintClass}>
          Free — takes 10 seconds. Your data stays in your browser.
        </p>
      </div>
    </div>
  );

  if (inline) {
    return cardNode;
  }

  return (
    <section
      aria-label="Sign in to view full dashboard"
      className={`${bandClass} py-8 sm:py-10 md:py-12`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">{cardNode}</div>
    </section>
  );
}

interface GatedContentBlurProps {
  children: ReactNode;
  /** Optional dark presentation fade instead of theme band gradient */
  darkSurface?: boolean;
}

export function GatedContentBlur({ children, darkSurface = false }: GatedContentBlurProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.setAttribute('inert', '');
    (el as HTMLDivElement & { inert: boolean }).inert = true;
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="guest-gated-content"
      aria-hidden="true"
      className="relative overflow-hidden select-none pointer-events-none"
    >
      <div
        data-testid="guest-gated-blur-layer"
        className="blur-[8px] opacity-55 transition-none"
      >
        {children}
      </div>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-20 ${
          darkSurface
            ? 'bg-gradient-to-b from-[#0D0D12]/80 to-transparent'
            : 'bg-gradient-to-b from-[var(--band-bg)]/70 to-transparent'
        }`}
      />
    </div>
  );
}
