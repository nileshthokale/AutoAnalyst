import { AlertTriangle, Check, Eye, EyeOff } from 'lucide-react';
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

type AuthTab = 'signup' | 'login';
type PasswordStrengthLevel = 'Weak' | 'Okay' | 'Strong';

const ROLES: UserProfile['role'][] = ['Data Analyst', 'Student', 'Business'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const VALID_ROLES = new Set<UserProfile['role']>(['Student', 'Data Analyst', 'Business']);

function normalizeUserRole(raw: unknown): UserProfile['role'] {
  if (typeof raw === 'string' && VALID_ROLES.has(raw as UserProfile['role'])) {
    return raw as UserProfile['role'];
  }
  return 'Data Analyst';
}

export function evaluatePasswordStrength(password: string): {
  level: PasswordStrengthLevel;
  score: 0 | 1 | 2 | 3;
  hasMinLength: boolean;
  hasLettersAndNumbers: boolean;
  hasSymbol: boolean;
} {
  const hasMinLength = password.length >= 8;
  const hasLettersAndNumbers = /[a-zA-Z]/.test(password) && /[0-9]/.test(password);
  const hasSymbol = /[^a-zA-Z0-9]/.test(password);

  if (password.length === 0) {
    return { level: 'Weak', score: 0, hasMinLength, hasLettersAndNumbers, hasSymbol };
  }

  if (!hasMinLength) {
    return { level: 'Weak', score: 1, hasMinLength, hasLettersAndNumbers, hasSymbol };
  }

  if (hasLettersAndNumbers && (hasSymbol || password.length >= 12)) {
    return { level: 'Strong', score: 3, hasMinLength, hasLettersAndNumbers, hasSymbol };
  }

  if (hasLettersAndNumbers || hasSymbol || password.length >= 10) {
    return { level: 'Okay', score: 2, hasMinLength, hasLettersAndNumbers, hasSymbol };
  }

  return { level: 'Weak', score: 1, hasMinLength, hasLettersAndNumbers, hasSymbol };
}

export function LoginPage({
  onComplete,
  onOpenPrivacy,
  notice,
  theme = 'light',
}: LoginPageProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('signup');

  // Create account form state
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [signupRole, setSignupRole] = useState<UserProfile['role']>('Data Analyst');

  // Log in form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Shared error / busy / Google state
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);
  const [googleBtnFailed, setGoogleBtnFailed] = useState(false);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<GoogleIdentityProfile | null>(null);
  const [pendingGoogleCredential, setPendingGoogleCredential] = useState<string | null>(null);
  const [googleRole, setGoogleRole] = useState<UserProfile['role']>('Data Analyst');

  const formRef = useRef<HTMLFormElement | null>(null);
  const signupNameRef = useRef<HTMLInputElement | null>(null);
  const signupEmailRef = useRef<HTMLInputElement | null>(null);
  const signupPasswordRef = useRef<HTMLInputElement | null>(null);
  const loginEmailRef = useRef<HTMLInputElement | null>(null);
  const loginPasswordRef = useRef<HTMLInputElement | null>(null);
  const googleBtnHostRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const googleClientId = getGoogleClientId();
  const passwordStrength = evaluatePasswordStrength(signupPassword);

  const exchangeGoogleCredentialForSession = async (
    credential: string,
    role: UserProfile['role'],
    parsed: GoogleIdentityProfile
  ) => {
    setIsSubmitting(true);
    setError(null);
    setGoogleNotice(null);
    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          credential,
          role,
          provider: 'google',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        user?: { name?: string; email?: string; role?: string; photo?: string };
      };
      if (res.ok && data.ok && data.user?.email && data.token) {
        onCompleteRef.current({
          mode: 'live',
          name: (data.user.name ?? '').trim() || parsed.name,
          email: data.user.email,
          role: normalizeUserRole(data.user.role ?? role),
          photo: data.user.photo ?? parsed.photo,
          authProvider: 'google',
          sessionToken: data.token,
        });
        return;
      }
      setGoogleNotice(
        'We could not verify that Google sign-in right now. Please try again or use your email and password below.'
      );
    } catch {
      setGoogleNotice(
        'We could not reach the server to finish Google sign-in. Please try again in a moment.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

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
                'Google sign-in did not finish. Please try again or use your email and password below.'
              );
              return;
            }
            const parsed = parseGoogleIdToken(response.credential, {
              expectedClientId: googleClientId,
            });
            if (!parsed) {
              setGoogleNotice(
                'We could not verify that Google sign-in. Please try again or use your email and password below.'
              );
              return;
            }

            setError(null);
            setGoogleNotice(null);

            const savedRole = getSavedGoogleRole(parsed.email);
            if (savedRole) {
              void exchangeGoogleCredentialForSession(response.credential, savedRole, parsed);
            } else {
              setGoogleRole('Data Analyst');
              setPendingGoogleCredential(response.credential);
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
        ? 'Google sign-in could not load right now. Please use your email and password below.'
        : 'Google sign-in is unavailable here. Use your email and password below.'
    );
    window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (activeTab === 'signup') {
        signupNameRef.current?.focus({ preventScroll: true });
      } else {
        loginEmailRef.current?.focus({ preventScroll: true });
      }
    });
  };

  const handleGoogleRoleComplete = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingGoogleUser || !pendingGoogleCredential || isSubmitting) return;
    saveGoogleRole(pendingGoogleUser.email, googleRole);
    void exchangeGoogleCredentialForSession(pendingGoogleCredential, googleRole, pendingGoogleUser);
  };

  const switchTab = (tab: AuthTab) => {
    setActiveTab(tab);
    setError(null);
    setGoogleNotice(null);
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedName = signupName.trim();
    const trimmedEmail = signupEmail.trim().toLowerCase();

    if (!trimmedName) {
      setError('Please enter your full name.');
      signupNameRef.current?.focus();
      return;
    }

    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      signupEmailRef.current?.focus();
      return;
    }

    if (signupPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      signupPasswordRef.current?.focus();
      return;
    }

    setError(null);
    setGoogleNotice(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          password: signupPassword,
          role: signupRole,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        user?: { name?: string; email?: string; role?: string };
        error?: string;
      };

      if (res.ok && data.ok && data.user?.email && data.token) {
        onComplete({
          mode: 'live',
          name: (data.user.name ?? '').trim() || trimmedName,
          email: data.user.email,
          role: normalizeUserRole(data.user.role ?? signupRole),
          authProvider: 'email',
          sessionToken: data.token,
        });
        return;
      }

      if (res.status === 409 || data.error === 'account-exists') {
        setError('This email already has an account — use Log in.');
        return;
      }

      if (res.status === 429 || data.error === 'rate-limited') {
        setError('Too many sign-up attempts right now. Please try again later.');
        return;
      }

      if (data.error === 'password-too-short') {
        setError('Password must be at least 8 characters.');
        signupPasswordRef.current?.focus();
        return;
      }

      setError('We could not create your account right now. Please try again in a moment.');
    } catch {
      setError('We could not reach the server. Please check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedEmail = loginEmail.trim().toLowerCase();
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail) || !loginPassword) {
      setError('Email or password is wrong. Check both and try again.');
      return;
    }

    setError(null);
    setGoogleNotice(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          password: loginPassword,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        token?: string;
        user?: { name?: string; email?: string; role?: string };
      };

      if (res.ok && data.ok && data.user?.email && data.token) {
        onComplete({
          mode: 'live',
          name: (data.user.name ?? '').trim() || data.user.email.split('@')[0],
          email: data.user.email,
          role: normalizeUserRole(data.user.role),
          authProvider: 'email',
          sessionToken: data.token,
        });
        return;
      }

      if (res.status === 429 || data.error === 'account-locked') {
        setError('Too many failed attempts. Try again after 15 minutes.');
        return;
      }

      if (res.status === 401 || data.error === 'invalid') {
        setError('Email or password is wrong. Check both and try again.');
        return;
      }

      setError('We could not log you in right now. Please try again in a moment.');
    } catch {
      setError('We could not reach the server. Please check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const strengthBarColor =
    passwordStrength.score === 3
      ? 'bg-emerald-600 dark:bg-emerald-400'
      : passwordStrength.score === 2
        ? 'bg-amber-500 dark:bg-amber-400'
        : 'bg-rose-500 dark:bg-rose-400';

  const strengthTextColor =
    passwordStrength.score === 3
      ? 'text-emerald-700 dark:text-emerald-300'
      : passwordStrength.score === 2
        ? 'text-amber-700 dark:text-amber-300'
        : 'text-rose-700 dark:text-rose-300';

  return (
    <main>
      <section
        aria-labelledby="login-heading"
        className="band-primary pt-24 md:pt-28 xl:pt-32 pb-16 md:pb-24 xl:pb-28"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          {/* Centred heading */}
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
                Use Google in one click, or create a free email account with a password.
              </p>
            </HeroBlock>
          </div>

          {/* Centred sign-in card */}
          <div className="mt-7 sm:mt-9 max-w-[520px] mx-auto rounded-[24px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 sm:p-8 md:p-10">
            {notice && !pendingGoogleUser && (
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
                    onClick={() => {
                      setPendingGoogleUser(null);
                      setPendingGoogleCredential(null);
                    }}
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

                {/* (c) Two-tab switcher: Create account | Log in */}
                <div
                  role="tablist"
                  aria-label="Email account options"
                  className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)] mb-6"
                >
                  <button
                    type="button"
                    role="tab"
                    id="tab-signup"
                    aria-selected={activeTab === 'signup'}
                    aria-controls="panel-signup"
                    onClick={() => switchTab('signup')}
                    className={`h-10 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap transition-colors duration-200 cursor-pointer ${
                      activeTab === 'signup'
                        ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)]'
                        : 'text-[var(--band-secondary)] hover:text-[var(--band-fg)]'
                    }`}
                  >
                    Create account
                  </button>
                  <button
                    type="button"
                    role="tab"
                    id="tab-login"
                    aria-selected={activeTab === 'login'}
                    aria-controls="panel-login"
                    onClick={() => switchTab('login')}
                    className={`h-10 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap transition-colors duration-200 cursor-pointer ${
                      activeTab === 'login'
                        ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)]'
                        : 'text-[var(--band-secondary)] hover:text-[var(--band-fg)]'
                    }`}
                  >
                    Log in
                  </button>
                </div>

                {activeTab === 'signup' ? (
                  <form
                    ref={formRef}
                    id="panel-signup"
                    role="tabpanel"
                    aria-labelledby="tab-signup"
                    onSubmit={handleSignupSubmit}
                    noValidate
                    className="space-y-5"
                  >
                    <div>
                      <label htmlFor="signup-name" className="block meta-key mb-2">
                        Full name
                      </label>
                      <input
                        ref={signupNameRef}
                        id="signup-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        value={signupName}
                        onChange={(e) => {
                          setSignupName(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="e.g. Priya Deshmukh"
                        className="w-full h-12 px-4 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-fg)] placeholder:text-[var(--band-muted)] text-base"
                      />
                    </div>

                    <div>
                      <label htmlFor="signup-email" className="block meta-key mb-2">
                        Email
                      </label>
                      <input
                        ref={signupEmailRef}
                        id="signup-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={signupEmail}
                        onChange={(e) => {
                          setSignupEmail(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="e.g. priya@company.in"
                        className="w-full h-12 px-4 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-fg)] placeholder:text-[var(--band-muted)] text-base"
                      />
                    </div>

                    <div>
                      <label htmlFor="signup-password" className="block meta-key mb-2">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          ref={signupPasswordRef}
                          id="signup-password"
                          name="new-password"
                          type={showSignupPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          aria-describedby="signup-password-hints signup-no-reset-warning"
                          value={signupPassword}
                          onChange={(e) => {
                            setSignupPassword(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="At least 8 characters"
                          className="w-full h-12 pl-4 pr-12 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-fg)] placeholder:text-[var(--band-muted)] text-base"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignupPassword((v) => !v)}
                          aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-[10px] inline-flex items-center justify-center text-[var(--band-muted)] hover:text-[var(--band-fg)] transition-colors cursor-pointer"
                        >
                          {showSignupPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      {/* Live password strength meter + live checklist hints */}
                      <div id="signup-password-hints" className="mt-2.5 space-y-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex-1 grid grid-cols-3 gap-1.5"
                            aria-hidden="true"
                          >
                            {[1, 2, 3].map((segment) => (
                              <span
                                key={segment}
                                className={`h-1.5 rounded-full transition-colors duration-200 ${
                                  passwordStrength.score >= segment
                                    ? strengthBarColor
                                    : 'bg-[var(--band-alt-2)]'
                                }`}
                              />
                            ))}
                          </div>
                          {signupPassword.length > 0 && (
                            <span
                              data-testid="password-strength-label"
                              aria-live="polite"
                              className={`text-xs font-medium shrink-0 ${strengthTextColor}`}
                            >
                              {passwordStrength.level}
                            </span>
                          )}
                        </div>

                        <p className="text-xs leading-relaxed text-[var(--band-muted)] flex flex-wrap items-center gap-x-1.5 gap-y-1">
                          <span
                            className={`inline-flex items-center gap-1 transition-colors ${
                              passwordStrength.hasMinLength
                                ? 'text-[var(--band-fg)] font-medium'
                                : ''
                            }`}
                          >
                            {passwordStrength.hasMinLength && (
                              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                            )}
                            at least 8 characters
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`inline-flex items-center gap-1 transition-colors ${
                              passwordStrength.hasLettersAndNumbers
                                ? 'text-[var(--band-fg)] font-medium'
                                : ''
                            }`}
                          >
                            {passwordStrength.hasLettersAndNumbers && (
                              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                            )}
                            mix of letters and numbers
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`inline-flex items-center gap-1 transition-colors ${
                              passwordStrength.hasSymbol
                                ? 'text-[var(--band-fg)] font-medium'
                                : ''
                            }`}
                          >
                            {passwordStrength.hasSymbol && (
                              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                            )}
                            add a symbol for a stronger password
                          </span>
                        </p>
                      </div>

                      {/* Honest no-reset warning directly under the password field */}
                      <div
                        id="signup-no-reset-warning"
                        data-testid="no-reset-warning"
                        className="mt-3 p-3.5 rounded-[12px] bg-amber-500/10 border border-amber-600/30 dark:bg-amber-400/10 dark:border-amber-400/30 flex items-start gap-2.5"
                      >
                        <AlertTriangle
                          className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <p className="text-xs leading-relaxed text-[var(--band-fg)]">
                          Do not forget your password. AutoAnalyst has NO password reset — if you
                          lose it, you lose your account and all data saved in this browser.
                        </p>
                      </div>
                    </div>

                    <div>
                      <span className="block meta-key mb-2">Role</span>
                      <div
                        role="radiogroup"
                        aria-label="Your role"
                        className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                      >
                        {ROLES.map((item) => {
                          const active = signupRole === item;
                          return (
                            <button
                              key={item}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => setSignupRole(item)}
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
                        data-testid="auth-error"
                        className="text-sm text-[var(--band-fg)] bg-[var(--band-alt-2)] border border-[var(--line-hairline)] rounded-[12px] p-4"
                      >
                        {error}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="mt-1 w-full h-13 px-6 rounded-full btn-invert-solid text-sm font-medium flex items-center justify-between cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed group"
                    >
                      <span>{isSubmitting ? 'Creating account…' : 'Create free account'}</span>
                      <span
                        aria-hidden="true"
                        className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                      >
                        →
                      </span>
                    </button>
                  </form>
                ) : (
                  <form
                    ref={formRef}
                    id="panel-login"
                    role="tabpanel"
                    aria-labelledby="tab-login"
                    onSubmit={handleLoginSubmit}
                    noValidate
                    className="space-y-5"
                  >
                    <div>
                      <label htmlFor="login-email" className="block meta-key mb-2">
                        Email
                      </label>
                      <input
                        ref={loginEmailRef}
                        id="login-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={loginEmail}
                        onChange={(e) => {
                          setLoginEmail(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="e.g. priya@company.in"
                        className="w-full h-12 px-4 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-fg)] placeholder:text-[var(--band-muted)] text-base"
                      />
                    </div>

                    <div>
                      <label htmlFor="login-password" className="block meta-key mb-2">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          ref={loginPasswordRef}
                          id="login-password"
                          name="current-password"
                          type={showLoginPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => {
                            setLoginPassword(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="Your password"
                          className="w-full h-12 pl-4 pr-12 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-fg)] placeholder:text-[var(--band-muted)] text-base"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((v) => !v)}
                          aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-[10px] inline-flex items-center justify-center text-[var(--band-muted)] hover:text-[var(--band-fg)] transition-colors cursor-pointer"
                        >
                          {showLoginPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <p
                        data-testid="login-no-reset-note"
                        className="mt-2 text-xs text-[var(--band-muted)] leading-relaxed"
                      >
                        No password reset — lost passwords cannot be recovered.
                      </p>
                    </div>

                    {error && (
                      <p
                        role="alert"
                        data-testid="auth-error"
                        className="text-sm text-[var(--band-fg)] bg-[var(--band-alt-2)] border border-[var(--line-hairline)] rounded-[12px] p-4"
                      >
                        {error}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="mt-1 w-full h-13 px-6 rounded-full btn-invert-solid text-sm font-medium flex items-center justify-between cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed group"
                    >
                      <span>{isSubmitting ? 'Logging in…' : 'Log in'}</span>
                      <span
                        aria-hidden="true"
                        className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                      >
                        →
                      </span>
                    </button>
                  </form>
                )}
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
