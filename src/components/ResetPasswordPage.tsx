import { Eye, EyeOff } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { HeroBlock, HeroLines } from './MotionPrimitives';

interface ResetPasswordPageProps {
  onGoToLogin: () => void;
}

type ResetState = 'form' | 'success' | 'invalid';

const INVALID_LINK_MESSAGE =
  'This reset link is invalid or has expired. Ask for a new one from the login page.';

export function ResetPasswordPage({ onGoToLogin }: ResetPasswordPageProps) {
  const token = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('token')?.trim() ?? '';
  }, []);

  const [state, setState] = useState<ResetState>(() => (token ? 'form' : 'invalid'));
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const confirmInputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      passwordInputRef.current?.focus();
      return;
    }

    if (password !== confirmPassword) {
      setError('Both passwords must match.');
      confirmInputRef.current?.focus();
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });

      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };

      if (res.ok && data.ok) {
        setPassword('');
        setConfirmPassword('');
        setState('success');
        return;
      }

      if (res.status === 400 || data.error === 'invalid-or-expired') {
        setState('invalid');
        return;
      }

      setError('We could not update your password right now. Please try again in a moment.');
    } catch {
      setError('We could not reach the server. Please check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main>
      <section
        aria-labelledby="reset-password-heading"
        className="band-primary pt-24 md:pt-28 xl:pt-32 pb-16 md:pb-24 xl:pb-28"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="max-w-[38rem] mx-auto text-center">
            <HeroBlock delay={0.02} y={8}>
              <p className="meta-key mb-3 sm:mb-4">Account Recovery</p>
            </HeroBlock>

            <HeroLines
              lines={['Reset your password']}
              as="h1"
              id="reset-password-heading"
              className="font-serif-display text-3xl sm:text-5xl text-[var(--band-display)] leading-[1.08] tracking-[-0.02em] text-balance"
              baseDelay={0.04}
            />

            <HeroBlock delay={0.06} y={8}>
              <p className="mt-3 sm:mt-4 type-body text-[var(--band-secondary)] text-balance">
                Choose a new password of at least 8 characters for your AutoAnalyst account.
              </p>
            </HeroBlock>
          </div>

          <div className="mt-7 sm:mt-9 max-w-[520px] mx-auto rounded-[24px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 sm:p-8 md:p-10">
            {state === 'success' ? (
              <div data-testid="reset-success-state" className="space-y-6">
                <div
                  role="status"
                  className="p-4 rounded-[12px] bg-[var(--band-alt-2)] border border-[var(--line-hairline)] text-[var(--band-fg)] text-sm leading-relaxed"
                >
                  Password changed — you can now log in
                </div>
                <button
                  type="button"
                  onClick={onGoToLogin}
                  className="w-full h-13 px-6 rounded-full btn-invert-solid text-sm font-medium flex items-center justify-between cursor-pointer group"
                >
                  <span>Go to log in</span>
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                  >
                    →
                  </span>
                </button>
              </div>
            ) : state === 'invalid' ? (
              <div data-testid="reset-invalid-state" className="space-y-6">
                <p
                  role="alert"
                  className="p-4 rounded-[12px] bg-[var(--band-alt-2)] border border-[var(--line-hairline)] text-[var(--band-fg)] text-sm leading-relaxed"
                >
                  {INVALID_LINK_MESSAGE}
                </p>
                <button
                  type="button"
                  onClick={onGoToLogin}
                  className="w-full h-13 px-6 rounded-full btn-invert-solid text-sm font-medium flex items-center justify-between cursor-pointer group"
                >
                  <span>Go to log in</span>
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                  >
                    →
                  </span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <div>
                  <label htmlFor="reset-new-password" className="block meta-key mb-2">
                    New password
                  </label>
                  <div className="relative">
                    <input
                      ref={passwordInputRef}
                      id="reset-new-password"
                      name="new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="At least 8 characters"
                      className="w-full h-12 pl-4 pr-12 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-fg)] placeholder:text-[var(--band-muted)] text-base"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-[10px] inline-flex items-center justify-center text-[var(--band-muted)] hover:text-[var(--band-fg)] transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="reset-confirm-password" className="block meta-key mb-2">
                    Confirm password
                  </label>
                  <div className="relative">
                    <input
                      ref={confirmInputRef}
                      id="reset-confirm-password"
                      name="confirm-password"
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Re-enter your new password"
                      className="w-full h-12 pl-4 pr-12 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-fg)] placeholder:text-[var(--band-muted)] text-base"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={showConfirm ? 'Hide password confirmation' : 'Show password confirmation'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-[10px] inline-flex items-center justify-center text-[var(--band-muted)] hover:text-[var(--band-fg)] transition-colors cursor-pointer"
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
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
                  disabled={isSubmitting}
                  className="mt-1 w-full h-13 px-6 rounded-full btn-invert-solid text-sm font-medium flex items-center justify-between cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed group"
                >
                  <span>{isSubmitting ? 'Updating password…' : 'Set new password'}</span>
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                  >
                    →
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
