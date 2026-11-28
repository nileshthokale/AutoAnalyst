import { useEffect, useRef, useState } from 'react';
import {
  getGoogleClientId,
  getSavedGoogleRole,
  loadGoogleIdentityScript,
  parseGoogleIdToken,
  saveGoogleRole,
} from '../engine/googleAuth';
import type { GoogleIdentityProfile } from '../engine/googleAuth';
import type { HistoryEntrySummary } from '../engine/historyStore';
import { isLocalHostname } from '../engine/mode';
import { SAMPLE_CATALOG } from '../engine/sampleCatalog';
import type { SampleDatasetMeta } from '../engine/sampleCatalog';
import type { UserProfile } from '../engine/types';
import { AuroraHero } from './AuroraHero';
import type { ThemeMode } from './Header';
import { HomeHistorySection } from './HomeHistorySection';
import { MarqueeStrip } from './MarqueeStrip';
import { ScrollReveal } from './MotionPrimitives';
import { SeoLandingContent } from './SeoLandingContent';

interface SignInScreenProps {
  onComplete: (profile: UserProfile) => void;
  onSampleSelected: (sample: SampleDatasetMeta) => void;
  notice?: string | null;
  heroAnimateDelay?: number;
  onOpenPrivacy?: () => void;
  onContinueLocal?: () => void;
  highlightSignal?: number;
  theme?: ThemeMode;
  historyEntries?: HistoryEntrySummary[];
  onOpenHistoryEntry?: (id: string) => void;
  onDeleteHistoryEntry?: (id: string) => void;
  onOpenHistoryPage?: () => void;
}

const ROLES: UserProfile['role'][] = ['Data Analyst', 'Student', 'Business'];

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    title: 'Drop any data file',
    detail:
      'Upload a CSV, Excel (.xlsx), JSON, or XML file — or open one of three built-in sample datasets in a single click.',
  },
  {
    num: '02',
    title: 'Automatic cleaning and checks',
    detail:
      'Every column type is detected automatically. Mixed dates, ₹ currency text, duplicates, and summary rows are cleaned in your browser.',
  },
  {
    num: '03',
    title: 'One-view dashboard and exports',
    detail:
      'Review plain-language Manager Questions, Key Insights, charts, alerts, and open your cleaned file directly in Power BI or download as CSV, HTML, PDF, or ZIP.',
  },
];

export function SignInScreen({
  onComplete,
  onSampleSelected,
  notice,
  heroAnimateDelay = 0.08,
  onOpenPrivacy,
  onContinueLocal,
  highlightSignal = 0,
  theme = 'light',
  historyEntries = [],
  onOpenHistoryEntry,
  onDeleteHistoryEntry,
  onOpenHistoryPage,
}: SignInScreenProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserProfile['role']>('Data Analyst');
  const [error, setError] = useState<string | null>(null);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);
  const [googleBtnFailed, setGoogleBtnFailed] = useState(false);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<GoogleIdentityProfile | null>(null);
  const [googleRole, setGoogleRole] = useState<UserProfile['role']>('Data Analyst');
  const [isHighlighted, setIsHighlighted] = useState(false);

  const formRef = useRef<HTMLFormElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const googleBtnHostRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const googleClientId = getGoogleClientId();

  useEffect(() => {
    if (!highlightSignal) return;
    setIsHighlighted(true);
    const timer = window.setTimeout(() => {
      setIsHighlighted(false);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [highlightSignal]);

  // Mount real Google Identity Services sign-in button only when VITE_GOOGLE_CLIENT_ID is configured
  useEffect(() => {
    if (!googleClientId || pendingGoogleUser) return;
    let cancelled = false;

    loadGoogleIdentityScript()
      .then((gisApi) => {
        if (cancelled) return;
        const host = googleBtnHostRef.current;
        if (!host) return;

        gisApi.initialize({
          client_id: googleClientId,
          callback: (response) => {
            if (!response?.credential) {
              setGoogleNotice(
                'Google sign-in did not return an account token. Please try again or continue with your name and email below.'
              );
              return;
            }
            const parsed = parseGoogleIdToken(response.credential, {
              expectedClientId: googleClientId,
            });
            if (!parsed) {
              setGoogleNotice(
                'We could not verify that Google sign-in token. Please try again or continue with your name and email below.'
              );
              return;
            }

            setError(null);
            setGoogleNotice(null);

            const savedRole = getSavedGoogleRole(parsed.email);
            if (savedRole) {
              onCompleteRef.current({
                mode: 'live',
                name: parsed.name,
                email: parsed.email,
                role: savedRole,
                photo: parsed.photo,
                authProvider: 'google',
              });
            } else {
              setGoogleRole('Data Analyst');
              setPendingGoogleUser(parsed);
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        host.replaceChildren();
        const targetWidth = Math.min(Math.max(host.clientWidth || 360, 240), 400);
        gisApi.renderButton(host, {
          type: 'standard',
          theme: theme === 'dark' ? 'filled_black' : 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'pill',
          logo_alignment: 'left',
          width: targetWidth,
        });
        setGoogleBtnFailed(false);
      })
      .catch(() => {
        if (!cancelled) {
          setGoogleBtnFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [googleClientId, theme, pendingGoogleUser]);

  const handleGoogleFallbackClick = () => {
    setError(null);
    setGoogleNotice(
      googleClientId
        ? 'Google sign-in could not load right now. Please continue with your name and email below — it takes 10 seconds.'
        : 'Google sign-in is coming soon. For now, continue with your name and email below — it takes 10 seconds.'
    );
    window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      nameInputRef.current?.focus({ preventScroll: true });
    });
  };

  const handleGoogleRoleComplete = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingGoogleUser) return;
    saveGoogleRole(pendingGoogleUser.email, googleRole);
    onComplete({
      mode: 'live',
      name: pendingGoogleUser.name,
      email: pendingGoogleUser.email,
      role: googleRole,
      photo: pendingGoogleUser.photo,
      authProvider: 'google',
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setError('Please enter your name to continue.');
      nameInputRef.current?.focus();
      return;
    }

    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address to continue.');
      emailInputRef.current?.focus();
      return;
    }

    setError(null);
    setGoogleNotice(null);
    onComplete({
      mode: 'live',
      name: trimmedName,
      email: trimmedEmail,
      role,
      authProvider: 'form',
    });
  };

  const scrollToSignIn = () => {
    const el = document.getElementById('section-signin');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToSamples = () => {
    const el = document.getElementById('section-samples');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <main>
      {/* 1. Full-Viewport 100vh Iridescent Aurora Hero */}
      <AuroraHero
        scrollLabel="Sign in to start"
        onScrollCue={scrollToSignIn}
        animateDelay={heroAnimateDelay}
        secondaryAction={{ label: 'Explore sample datasets ↓', onClick: scrollToSamples }}
      />

      {/* 2. Autonomous Marquee Strip */}
      <MarqueeStrip />

      {/* 3. Sign-in Workspace Section — Full-Height Scene (10–12rem desktop padding, 6–8rem tablet, ~4rem mobile) & Rounded 24px Editorial Panels */}
      <section
        id="section-signin"
        data-highlighted={isHighlighted ? 'true' : 'false'}
        className="band-primary min-h-0 xl:min-h-[92svh] flex flex-col justify-center py-16 md:py-24 lg:py-32 xl:py-48 scroll-mt-12"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div
            className={`grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch rounded-[28px] transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              isHighlighted
                ? 'ring-2 ring-[var(--band-inv-bg)]/45 shadow-[0_0_0_8px_rgba(108,206,224,0.22),0_18px_48px_-14px_rgba(17,17,20,0.18)] dark:shadow-[0_0_0_8px_rgba(123,220,235,0.24),0_18px_48px_-14px_rgba(0,0,0,0.5)]'
                : 'ring-0 shadow-none'
            }`}
          >
            {/* Left: Atmospheric Dark Panel with Cream Didone Serif Statement */}
            <ScrollReveal className="lg:col-span-5 atmospheric-panel rounded-[24px] p-6 md:p-10 xl:p-14 flex flex-col justify-between">
              <div>
                <p className="meta-key text-[#9E9990] mb-4 sm:mb-6">Workspace Access</p>
                <h2 className="type-serif-statement text-[#F7F3EA]">
                  From raw spreadsheet to clear answers, in one run.
                </h2>
              </div>

              <div className="mt-8 sm:mt-12 pt-6 sm:pt-8 border-t border-[#F7F3EA]/14 space-y-2 text-sm text-[#C5C0B5]">
                <p>No setup, no formulas, no manual column mapping.</p>
                <p className="text-sm xl:text-xs text-[#9E9990]">
                  Your uploaded files stay inside your browser and are never uploaded to our servers.
                  {onOpenPrivacy && (
                    <>
                      {' '}
                      <button
                        type="button"
                        onClick={onOpenPrivacy}
                        className="link-slide text-[#F7F3EA] hover:opacity-80 cursor-pointer ml-1"
                      >
                        Privacy
                      </button>
                    </>
                  )}
                </p>
              </div>
            </ScrollReveal>

            {/* Right: Crisp Rounded 24px Sign-in Card */}
            <ScrollReveal
              delay={0.08}
              className="lg:col-span-7 rounded-[24px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 md:p-10 xl:p-14"
            >
              {pendingGoogleUser ? (
                <div>
                  <p className="meta-key mb-3 sm:mb-4">One quick question</p>
                  <h2 className="type-section">What best describes you?</h2>
                  <p className="mt-3 sm:mt-4 type-body text-[var(--band-secondary)]">
                    We only ask this once so AutoAnalyst can tailor your workspace.
                  </p>

                  <div className="mt-6 p-4 rounded-[16px] bg-[var(--band-bg)] border border-[var(--line-hairline)] flex items-center gap-3.5">
                    {pendingGoogleUser.photo ? (
                      <img
                        src={pendingGoogleUser.photo}
                        alt={`${pendingGoogleUser.name} profile photo`}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-full object-cover shrink-0 border border-[var(--line-hairline)]"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="w-11 h-11 rounded-full bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)] text-sm font-medium inline-flex items-center justify-center shrink-0"
                      >
                        {pendingGoogleUser.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--band-fg)] truncate">
                        {pendingGoogleUser.name}
                      </p>
                      <p className="text-xs text-[var(--band-muted)] truncate">
                        {pendingGoogleUser.email}
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleGoogleRoleComplete} className="mt-6 space-y-6">
                    <div
                      role="radiogroup"
                      aria-label="What best describes you?"
                      className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                    >
                      {ROLES.map((item) => {
                        const active = googleRole === item;
                        return (
                          <button
                            key={item}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setGoogleRole(item)}
                            className={`h-12 px-4 rounded-full text-sm sm:text-xs tracking-[0.02em] whitespace-nowrap cursor-pointer transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                              active
                                ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)] font-medium'
                                : 'btn-invert-surface text-[var(--band-secondary)]'
                            }`}
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="submit"
                      className="w-full h-14 px-6 rounded-full btn-invert-solid text-sm font-medium flex items-center justify-between cursor-pointer group"
                    >
                      <span>Continue to AutoAnalyst</span>
                      <span
                        aria-hidden="true"
                        className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                      >
                        →
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPendingGoogleUser(null)}
                      className="w-full min-h-[44px] text-xs text-[var(--band-secondary)] hover:text-[var(--band-fg)] cursor-pointer"
                    >
                      Use a different account
                    </button>
                  </form>
                </div>
              ) : (
                <>
                  <p className="meta-key mb-3 sm:mb-4">Sign In</p>
                  <h2 className="type-section">Continue to AutoAnalyst</h2>
                  <p className="mt-3 sm:mt-4 type-body text-[var(--band-secondary)]">
                    Sign in with Google or enter your basic details below to open the workspace.
                  </p>

                  {notice && (
                    <div
                      role="status"
                      className="mt-6 p-4 rounded-[12px] bg-[var(--band-alt-2)] border border-[var(--line-hairline)] text-[var(--band-fg)] text-sm"
                    >
                      {notice}
                    </div>
                  )}

                  {/* Real Google Identity Services button when VITE_GOOGLE_CLIENT_ID is set; honest coming-soon button otherwise */}
                  {googleClientId && !googleBtnFailed ? (
                    <div className="mt-6 sm:mt-8">
                      <div
                        ref={googleBtnHostRef}
                        data-testid="google-signin-container"
                        className="min-h-[44px] flex items-center"
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleGoogleFallbackClick}
                      className="mt-6 sm:mt-8 w-full h-14 px-6 rounded-full btn-invert-solid text-sm font-medium flex items-center justify-between cursor-pointer group"
                    >
                      <span className="inline-flex items-center gap-3">
                        <svg className="w-4 h-4 shrink-0" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            fill="currentColor"
                            d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65zM12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.4v3.1A12 12 0 0 0 12 24zM5.39 14.33a7.2 7.2 0 0 1 0-4.66V6.57H1.4a12 12 0 0 0 0 10.86l3.99-3.1zM12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.4 6.57l3.99 3.1A7.17 7.17 0 0 1 12 4.75z"
                          />
                        </svg>
                        <span>Sign in with Google</span>
                      </span>
                      <span
                        aria-hidden="true"
                        className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                      >
                        →
                      </span>
                    </button>
                  )}

                  {googleNotice && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="mt-4 p-4 rounded-[12px] bg-[var(--band-alt-2)] border border-[var(--line-hairline)] text-[var(--band-fg)] text-sm leading-relaxed"
                    >
                      {googleNotice}
                    </div>
                  )}

                  <p className="my-6 sm:my-8 meta-key">or continue with name and email</p>

                  <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5 sm:space-y-6">
                <div>
                  <label
                    htmlFor="signin-name"
                    className="block meta-key mb-2.5"
                  >
                    Your name
                  </label>
                  <input
                    ref={nameInputRef}
                    id="signin-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="e.g. Priya Deshmukh"
                    className="w-full h-13 px-4 sm:px-5 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-fg)] placeholder:text-[var(--band-muted)] text-base"
                  />
                </div>

                <div>
                  <label
                    htmlFor="signin-email"
                    className="block meta-key mb-2.5"
                  >
                    Work or student email
                  </label>
                  <input
                    ref={emailInputRef}
                    id="signin-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="e.g. priya@company.in"
                    className="w-full h-13 px-4 sm:px-5 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-fg)] placeholder:text-[var(--band-muted)] text-base"
                  />
                </div>

                <div>
                  <span className="block meta-key mb-2.5">Who are you?</span>
                  <div
                    role="radiogroup"
                    aria-label="Your role"
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                  >
                    {ROLES.map((item) => {
                      const active = role === item;
                      return (
                        <button
                          key={item}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setRole(item)}
                          className={`h-11 px-3 rounded-full text-sm sm:text-xs tracking-[0.02em] whitespace-nowrap cursor-pointer transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                            active
                              ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)] font-medium'
                              : 'btn-invert-surface text-[var(--band-secondary)]'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-sm text-[var(--band-fg)] bg-[var(--band-alt-2)] rounded-[12px] p-4">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="mt-2 w-full h-14 px-6 rounded-full btn-invert-solid text-sm font-medium flex items-center justify-between cursor-pointer group"
                >
                  <span>Continue to AutoAnalyst</span>
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                  >
                    →
                  </span>
                </button>
              </form>

              {onContinueLocal && isLocalHostname() && (
                <div className="mt-5 text-center">
                  <button
                    type="button"
                    onClick={onContinueLocal}
                    className="min-h-[44px] px-3 text-sm text-[var(--band-secondary)] hover:text-[var(--band-fg)] link-slide inline-flex items-center justify-center cursor-pointer"
                  >
                    Continue without signing in →
                  </button>
                </div>
              )}
                </>
              )}
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 4. Built-in Sample Datasets — Open for instant guest trial without sign-in */}
      <section
        id="section-samples"
        className="band-contrast min-h-0 xl:min-h-[92svh] flex flex-col justify-center py-16 md:py-24 lg:py-32 xl:py-48 scroll-mt-12"
        aria-labelledby="guest-sample-datasets-heading"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal>
            <p className="meta-key mb-4 sm:mb-6">Sample Data · No Sign-In Required</p>
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-8">
              <h2 id="guest-sample-datasets-heading" className="type-mega max-w-[54rem]">
                Try real datasets.
              </h2>
              <p className="text-base text-[var(--band-secondary)] max-w-[24rem]">
                Explore every dashboard style, Customise panel, and chart on any built-in sample right now — sign in only when you upload your own file or download reports.
              </p>
            </div>
          </ScrollReveal>

          <div className="mt-10 md:mt-16 xl:mt-24 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 xl:gap-8 items-stretch">
            {SAMPLE_CATALOG.map((sample, idx) => (
              <ScrollReveal key={sample.id} delay={idx * 0.08} className="flex">
                <button
                  type="button"
                  onClick={() => onSampleSelected(sample)}
                  className="card-invert rounded-[24px] text-left flex flex-col justify-between min-h-[260px] md:min-h-[340px] xl:min-h-[420px] p-6 md:p-8 lg:p-9 xl:p-12 w-full cursor-pointer"
                >
                  <div>
                    <div className="flex items-start justify-between gap-4 mb-6 md:mb-8 xl:mb-10">
                      <span className="text-4xl md:text-5xl xl:text-6xl font-light tracking-[-0.04em] leading-none text-[var(--band-display)] card-invert-title tabular-nums">
                        0{idx + 1}
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-2xl text-[var(--band-fg)] card-invert-arrow"
                      >
                        →
                      </span>
                    </div>

                    <p className="meta-key card-invert-meta tabular-nums mb-3 sm:mb-4">
                      {sample.rowCountLabel} · {sample.columnCountLabel}
                    </p>

                    <h3 className="font-serif-display text-2xl md:text-3xl xl:text-4xl text-[var(--band-display)] card-invert-title">
                      {sample.title}
                    </h3>
                    <p className="mt-3 sm:mt-5 text-[15px] md:text-base xl:text-lg leading-relaxed text-[var(--band-secondary)] card-invert-body">
                      {sample.subtitle}
                    </p>
                  </div>

                  <div className="mt-8 md:mt-10 xl:mt-12 pt-5 sm:pt-6 border-t border-current/12 text-sm xl:text-xs text-[var(--band-muted)] card-invert-meta">
                    {sample.highlights}
                  </div>
                </button>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* 4b. Device-only Recent History section (shown only when saved analyses exist) */}
      {historyEntries.length > 0 && onOpenHistoryEntry && onDeleteHistoryEntry && onOpenHistoryPage && (
        <HomeHistorySection
          entries={historyEntries}
          onOpenEntry={onOpenHistoryEntry}
          onDeleteEntry={onDeleteHistoryEntry}
          onOpenHistoryPage={onOpenHistoryPage}
        />
      )}

      {/* 5. How It Works editorial overview — Full-Height Scene with Giant Numbered Rows */}
      <section
        id="section-how-it-works"
        aria-labelledby="heading-signin-how"
        className="band-primary min-h-0 xl:min-h-[92svh] flex flex-col justify-center py-16 md:py-24 lg:py-32 xl:py-48 scroll-mt-12"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal className="atmospheric-panel rounded-[24px] p-6 md:p-10 lg:p-16 xl:p-24">
            <p className="meta-key text-[#9E9990] mb-4 sm:mb-6">How It Works</p>
            <h2
              id="heading-signin-how"
              className="type-serif-statement text-[#F7F3EA] max-w-[52rem]"
            >
              Three automatic steps. Clear answers in one run.
            </h2>

            <div className="mt-10 md:mt-16 xl:mt-24 border-t border-[#F7F3EA]/14">
              {HOW_IT_WORKS_STEPS.map((step, idx) => (
                <ScrollReveal
                  key={step.num}
                  delay={idx * 0.08}
                  className="py-8 md:py-12 xl:py-16 border-b border-[#F7F3EA]/14 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 xl:gap-10 items-baseline"
                >
                  <div className="lg:col-span-2">
                    <span className="text-5xl md:text-7xl xl:text-8xl font-light tracking-[-0.04em] leading-none text-[#F7F3EA]/90 tabular-nums">
                      {step.num}
                    </span>
                  </div>
                  <div className="lg:col-span-5">
                    <h3 className="font-serif-display text-2xl md:text-4xl xl:text-5xl text-[#F7F3EA] leading-[1.1] sm:leading-[1.08]">
                      {step.title}
                    </h3>
                  </div>
                  <div className="lg:col-span-5">
                    <p className="text-[15px] md:text-base xl:text-lg leading-relaxed text-[#C5C0B5]">
                      {step.detail}
                    </p>
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 5. SEO Product Guide, Use Cases, Honest Comparison & FAQ */}
      <SeoLandingContent />
    </main>
  );
}
