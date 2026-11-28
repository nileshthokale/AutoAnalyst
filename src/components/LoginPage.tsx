import { Eye, EyeOff } from 'lucide-react';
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
type CardView = 'auth' | 'verify-otp' | 'forgot';

const ROLES: UserProfile['role'][] = ['Data Analyst', 'Student', 'Business'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const VALID_ROLES = new Set<UserProfile['role']>(['Student', 'Data Analyst', 'Business']);

function normalizeUserRole(raw: unknown): UserProfile['role'] {
  if (typeof raw === 'string' && VALID_ROLES.has(raw as UserProfile['role'])) {
    return raw as UserProfile['role'];
  }
  return 'Data Analyst';
}

export function LoginPage({
  onComplete,
  onOpenPrivacy,
  notice,
  theme = 'light',
}: LoginPageProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('signup');
  const [cardView, setCardView] = useState<CardView>('auth');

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

  // Verification (OTP) view state
  const [verifyEmail, setVerifyEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [verifyInfo, setVerifyInfo] = useState<string | null>(null);
  const [resendStatus, setResendStatus] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Forgot password view state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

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
  const otpInputRef = useRef<HTMLInputElement | null>(null);
  const forgotEmailRef = useRef<HTMLInputElement | null>(null);
  const googleBtnHostRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const googleClientId = getGoogleClientId();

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
    if (!googleClientId || pendingGoogleUser || cardView !== 'auth') return;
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
  }, [googleClientId, theme, pendingGoogleUser, cardView]);

  // 60-second visible countdown timer for Resend OTP
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (cardView === 'verify-otp') {
      window.requestAnimationFrame(() => {
        otpInputRef.current?.focus();
      });
    } else if (cardView === 'forgot') {
      window.requestAnimationFrame(() => {
        forgotEmailRef.current?.focus();
      });
    }
  }, [cardView]);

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
    setCardView('auth');
    setError(null);
    setGoogleNotice(null);
    setForgotSent(false);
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
        pendingVerification?: boolean;
        cooldownSeconds?: number;
        retryAfterSeconds?: number;
        error?: string;
      };

      if (res.ok && data.ok && data.pendingVerification) {
        setVerifyEmail(trimmedEmail);
        setOtpCode('');
        setVerifyInfo(null);
        setResendStatus(null);
        setError(null);
        setResendCooldown(Math.max(1, Number(data.cooldownSeconds) || 60));
        setCardView('verify-otp');
        return;
      }

      if (res.status === 409 || data.error === 'account-exists') {
        setError('This email already has an account — use Log in.');
        return;
      }

      if (res.status === 429 || data.error === 'rate-limited') {
        const waitSecs = Math.max(1, Number(data.retryAfterSeconds) || 60);
        setError(
          `Please wait ${waitSecs} seconds before requesting another verification code.`
        );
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

      if (res.status === 403 || data.error === 'not-verified') {
        setVerifyEmail(trimmedEmail);
        setOtpCode('');
        setResendStatus(null);
        setError(null);
        setVerifyInfo('This account is not verified yet — we just sent you a fresh code.');
        setResendCooldown(60);
        setCardView('verify-otp');
        void fetch('/api/resend-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: trimmedEmail }),
        })
          .then(async (resendRes) => {
            const resendData = (await resendRes.json().catch(() => ({}))) as {
              cooldownSeconds?: number;
              retryAfterSeconds?: number;
            };
            const secs = Number(resendData.retryAfterSeconds ?? resendData.cooldownSeconds);
            if (Number.isFinite(secs) && secs > 0) {
              setResendCooldown(Math.ceil(secs));
            }
          })
          .catch(() => {
            // Best-effort resend; user can also tap Resend code after countdown
          });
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

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const cleanCode = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setError('Enter the 6-digit code from your email.');
      otpInputRef.current?.focus();
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: verifyEmail,
          code: cleanCode,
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

      if (res.status === 401 || data.error === 'wrong-code') {
        setError('That code is wrong — check and try again.');
        otpInputRef.current?.focus();
        return;
      }

      if (res.status === 400 || data.error === 'invalid-or-expired') {
        setError(
          'That code has expired or was used too many times — tap Resend code for a fresh one.'
        );
        return;
      }

      setError('We could not verify that code right now. Please try again in a moment.');
    } catch {
      setError('We could not reach the server. Please check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    if (isResending || resendCooldown > 0 || !verifyEmail) return;
    setIsResending(true);
    setError(null);
    setResendStatus(null);

    try {
      const res = await fetch('/api/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: verifyEmail }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        cooldownSeconds?: number;
        retryAfterSeconds?: number;
        error?: string;
      };

      if (res.ok) {
        setOtpCode('');
        setResendCooldown(Math.max(1, Number(data.cooldownSeconds) || 60));
        setResendStatus('A new code is on its way.');
        otpInputRef.current?.focus();
      } else if (res.status === 429 || data.error === 'rate-limited') {
        const waitSecs = Math.max(1, Number(data.retryAfterSeconds) || 60);
        setResendCooldown(waitSecs);
        setError(`Please wait ${waitSecs} seconds before requesting another code.`);
      } else {
        setError('We could not send a new code right now. Please try again in a moment.');
      }
    } catch {
      setError('We could not reach the server. Please check your connection and try again.');
    } finally {
      setIsResending(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedEmail = forgotEmail.trim().toLowerCase();
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      forgotEmailRef.current?.focus();
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
      });

      if (res.ok) {
        setForgotSent(true);
      } else {
        setError('We could not send a reset link right now. Please try again in a moment.');
      }
    } catch {
      setError('We could not reach the server. Please check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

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
                Use Google in one click, or create a free email account with a quick verification
                code.
              </p>
            </HeroBlock>
          </div>

          {/* Centred sign-in card */}
          <div className="mt-7 sm:mt-9 max-w-[520px] mx-auto rounded-[24px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 sm:p-8 md:p-10">
            {notice && cardView === 'auth' && !pendingGoogleUser && (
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
            ) : cardView === 'verify-otp' ? (
              <div data-testid="otp-verification-view">
                <p className="meta-key mb-2.5">Email Verification</p>
                <h2 className="font-serif-display text-2xl sm:text-3xl text-[var(--band-display)] leading-snug">
                  Check your email
                </h2>
                <p className="mt-2.5 text-sm sm:text-base text-[var(--band-secondary)] leading-relaxed">
                  We sent a 6-digit code to{' '}
                  <span className="font-medium text-[var(--band-fg)]">{verifyEmail}</span>. It
                  expires in 10 minutes.
                </p>

                {verifyInfo && (
                  <div
                    role="status"
                    className="mt-5 p-4 rounded-[12px] bg-[var(--band-alt-2)] border border-[var(--line-hairline)] text-[var(--band-fg)] text-sm leading-relaxed"
                  >
                    {verifyInfo}
                  </div>
                )}

                <form onSubmit={handleVerifyOtpSubmit} noValidate className="mt-6 space-y-5">
                  <div>
                    <label htmlFor="otp-code-input" className="block meta-key mb-2">
                      6-digit code
                    </label>
                    <input
                      ref={otpInputRef}
                      id="otp-code-input"
                      name="otp"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setOtpCode(digits);
                        if (error) setError(null);
                      }}
                      placeholder="000000"
                      className="w-full h-14 px-4 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-fg)] placeholder:text-[var(--band-muted)] text-center font-mono text-2xl tracking-[0.35em] tabular-nums"
                    />
                  </div>

                  {error && (
                    <p
                      role="alert"
                      data-testid="otp-error"
                      className="text-sm text-[var(--band-fg)] bg-[var(--band-alt-2)] border border-[var(--line-hairline)] rounded-[12px] p-4"
                    >
                      {error}
                    </p>
                  )}

                  {resendStatus && (
                    <p
                      role="status"
                      data-testid="otp-resend-status"
                      className="text-sm text-[var(--band-fg)] bg-[var(--band-alt-2)] border border-[var(--line-hairline)] rounded-[12px] p-4"
                    >
                      {resendStatus}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-13 px-6 rounded-full btn-invert-solid text-sm font-medium flex items-center justify-between cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed group"
                  >
                    <span>{isSubmitting ? 'Verifying…' : 'Verify and sign in'}</span>
                    <span
                      aria-hidden="true"
                      className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                    >
                      →
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleResendCode}
                      disabled={isResending || resendCooldown > 0}
                      data-testid="resend-otp-button"
                      className={`min-h-[44px] text-xs font-medium tabular-nums ${
                        isResending || resendCooldown > 0
                          ? 'text-[var(--band-muted)] cursor-not-allowed opacity-70'
                          : 'text-[var(--band-fg)] link-slide cursor-pointer'
                      }`}
                    >
                      {isResending
                        ? 'Sending code…'
                        : resendCooldown > 0
                          ? `Resend code in ${resendCooldown}s`
                          : 'Resend code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCardView('auth');
                        setError(null);
                        setResendStatus(null);
                        setVerifyInfo(null);
                        setResendCooldown(0);
                      }}
                      className="min-h-[44px] text-xs text-[var(--band-secondary)] hover:text-[var(--band-fg)] cursor-pointer"
                    >
                      Use a different email
                    </button>
                  </div>
                </form>
              </div>
            ) : cardView === 'forgot' ? (
              <div data-testid="forgot-password-view">
                <p className="meta-key mb-2.5">Password Reset</p>
                <h2 className="font-serif-display text-2xl sm:text-3xl text-[var(--band-display)] leading-snug">
                  Forgot your password?
                </h2>
                <p className="mt-2.5 text-sm sm:text-base text-[var(--band-secondary)] leading-relaxed">
                  Enter your account email and we will send you a link to set a new password.
                </p>

                {forgotSent ? (
                  <div className="mt-6 space-y-5">
                    <div
                      role="status"
                      data-testid="forgot-sent-status"
                      className="p-4 rounded-[12px] bg-[var(--band-alt-2)] border border-[var(--line-hairline)] text-[var(--band-fg)] text-sm leading-relaxed"
                    >
                      If an account exists for that email, a reset link is on its way. It expires
                      in 1 hour.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCardView('auth');
                        setActiveTab('login');
                        setForgotSent(false);
                        setError(null);
                      }}
                      className="w-full h-12 px-5 rounded-full btn-invert-surface text-sm font-medium cursor-pointer"
                    >
                      Back to log in
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleForgotSubmit} noValidate className="mt-6 space-y-5">
                    <div>
                      <label htmlFor="forgot-email" className="block meta-key mb-2">
                        Email
                      </label>
                      <input
                        ref={forgotEmailRef}
                        id="forgot-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={forgotEmail}
                        onChange={(e) => {
                          setForgotEmail(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="e.g. priya@company.in"
                        className="w-full h-12 px-4 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-fg)] placeholder:text-[var(--band-muted)] text-base"
                      />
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
                      disabled={isSubmitting}
                      className="w-full h-13 px-6 rounded-full btn-invert-solid text-sm font-medium flex items-center justify-between cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed group"
                    >
                      <span>{isSubmitting ? 'Sending link…' : 'Send reset link'}</span>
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
                        setCardView('auth');
                        setActiveTab('login');
                        setError(null);
                      }}
                      className="w-full min-h-[44px] text-xs text-[var(--band-secondary)] hover:text-[var(--band-fg)] cursor-pointer"
                    >
                      Back to log in
                    </button>
                  </form>
                )}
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
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <label htmlFor="login-password" className="block meta-key">
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setForgotEmail(loginEmail.trim());
                            setForgotSent(false);
                            setError(null);
                            setCardView('forgot');
                          }}
                          className="text-xs text-[var(--band-secondary)] hover:text-[var(--band-fg)] link-slide cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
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
