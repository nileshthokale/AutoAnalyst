import { useEffect, useRef, useState } from 'react';
import {
  getGoogleClientId,
  getSavedGoogleRole,
  loadGoogleIdentityScript,
  parseGoogleIdToken,
  saveGoogleRole,
} from '../engine/googleAuth';
import type { GoogleIdentityProfile } from '../engine/googleAuth';
import type { UserProfile } from '../engine/types';
import type { ThemeMode } from './Header';
import { HeroBlock, HeroLines } from './MotionPrimitives';

interface LoginPageProps {
  onComplete: (profile: UserProfile) => void;
  onOpenPrivacy: () => void;
  notice?: string | null;
  theme?: ThemeMode;
}

const ROLES: UserProfile['role'][] = ['Data Analyst', 'Student', 'Business'];

export function LoginPage({
  onComplete,
  onOpenPrivacy,
  notice,
  theme = 'light',
}: LoginPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserProfile['role']>('Data Analyst');
  const [error, setError] = useState<string | null>(null);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);
  const [googleBtnFailed, setGoogleBtnFailed] = useState(false);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<GoogleIdentityProfile | null>(null);
  const [googleRole, setGoogleRole] = useState<UserProfile['role']>('Data Analyst');

  const formRef = useRef<HTMLFormElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const googleBtnHostRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const googleClientId = getGoogleClientId();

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

  return (
    <main>
      <section
        aria-labelledby="login-heading"
        className="band-primary pt-24 md:pt-28 xl:pt-32 pb-16 md:pb-24 xl:pb-28"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          {/* Centred heading & clear sign-in = automatic sign-up explanation */}
          <div className="max-w-[38rem] mx-auto text-center">
            <HeroBlock delay={0.02} y={8}>
              <p className="meta-key mb-3 sm:mb-4">Account</p>
            </HeroBlock>

            <HeroLines
              lines={['Sign in or create your account']}
              as="h1"
              id="login-heading"
              className="font-serif-display text-3xl sm:text-5xl text-[var(--band-display)] leading-[1.08] tracking-[-0.02em] text-balance"
              baseDelay={0.04}
            />

            <HeroBlock delay={0.06} y={8}>
              <p className="mt-3 sm:mt-4 type-body text-[var(--band-secondary)] text-balance">
                New here? Signing in creates your free account automatically — no password, no card,
                takes 10 seconds.
              </p>
            </HeroBlock>
          </div>

          {/* Centred sign-in card */}
          <div className="mt-7 sm:mt-9 max-w-[520px] mx-auto rounded-[24px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 sm:p-8 md:p-10">
            {notice && (
              <div
                role="status"
                data-testid="login-gate-notice"
                className="mb-6 p-4 rounded-[12px] bg-[var(--band-alt-2)] border border-[var(--line-hairline)] text-[var(--band-fg)] text-sm leading-relaxed"
              >
                {notice}
              </div>
            )}

            {pendingGoogleUser ? (
              <div>
                <p className="meta-key mb-2.5">One quick question</p>
                <h2 className="font-serif-display text-2xl sm:text-3xl text-[var(--band-display)] leading-snug">
                  What best describes you?
                </h2>
                <p className="mt-2.5 text-sm sm:text-base text-[var(--band-secondary)]">
                  We only ask this once so AutoAnalyst can tailor your workspace.
                </p>

                <div className="mt-5 p-4 rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] flex items-center gap-3.5">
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

                <form onSubmit={handleGoogleRoleComplete} className="mt-6 space-y-5">
                  <div
                    role="radiogroup"
                    aria-label="What best describes you?"
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2"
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
                          className={`h-11 px-3 rounded-full text-sm sm:text-xs tracking-[0.02em] whitespace-nowrap cursor-pointer transition-colors duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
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
                    className="w-full h-13 px-6 rounded-full btn-invert-solid text-sm font-medium flex items-center justify-between cursor-pointer group"
                  >
                    <span>Continue to AutoAnalyst</span>
                    <span
                      aria-hidden="true"
                      className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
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
                {/* (a) Real Google Identity Services button when VITE_GOOGLE_CLIENT_ID is set; fallback button otherwise */}
                {googleClientId && !googleBtnFailed ? (
                  <div
                    ref={googleBtnHostRef}
                    data-testid="google-signin-container"
                    className="min-h-[44px] w-full flex items-center justify-center"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={handleGoogleFallbackClick}
                    className="w-full h-13 px-6 rounded-full btn-invert-solid text-sm font-medium flex items-center justify-between cursor-pointer group"
                  >
                    <span className="inline-flex items-center gap-3">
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
                    </span>
                    <span
                      aria-hidden="true"
                      className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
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

                {/* (b) Divider */}
                <div className="my-6 flex items-center gap-3" role="separator">
                  <span className="h-px flex-1 bg-[var(--line-hairline)]" aria-hidden="true" />
                  <span className="meta-key shrink-0">or continue with email</span>
                  <span className="h-px flex-1 bg-[var(--line-hairline)]" aria-hidden="true" />
                </div>

                {/* (c) Existing name + email + role form */}
                <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5">
                  <div>
                    <label htmlFor="signin-name" className="block meta-key mb-2">
                      Full name
                    </label>
                    <input
                      ref={nameInputRef}
                      id="signin-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="e.g. Priya Deshmukh"
                      className="w-full h-12 px-4 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-fg)] placeholder:text-[var(--band-muted)] text-base"
                    />
                  </div>

                  <div>
                    <label htmlFor="signin-email" className="block meta-key mb-2">
                      Email
                    </label>
                    <input
                      ref={emailInputRef}
                      id="signin-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="e.g. priya@company.in"
                      className="w-full h-12 px-4 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-fg)] placeholder:text-[var(--band-muted)] text-base"
                    />
                  </div>

                  <div>
                    <span className="block meta-key mb-2">Role</span>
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
                            className={`h-11 px-3 rounded-full text-sm sm:text-xs tracking-[0.02em] whitespace-nowrap cursor-pointer transition-colors duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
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
                    <p
                      role="alert"
                      className="text-sm text-[var(--band-fg)] bg-[var(--band-alt-2)] border border-[var(--line-hairline)] rounded-[12px] p-4"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="mt-1 w-full h-13 px-6 rounded-full btn-invert-solid text-sm font-medium flex items-center justify-between cursor-pointer group"
                  >
                    <span>Continue to AutoAnalyst</span>
                    <span
                      aria-hidden="true"
                      className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                    >
                      →
                    </span>
                  </button>
                </form>
              </>
            )}
          </div>

          {/* (d) Privacy line under the card */}
          <p className="mt-5 max-w-[520px] mx-auto text-center text-xs sm:text-sm text-[var(--band-muted)] leading-relaxed">
            We never receive your Google password. Your files are processed in your browser and are
            never uploaded — see{' '}
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="link-slide text-[var(--band-fg)] hover:opacity-80 cursor-pointer font-medium"
            >
              Privacy
            </button>
            .
          </p>
        </div>
      </section>
    </main>
  );
}
