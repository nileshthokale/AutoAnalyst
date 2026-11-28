import type { UserProfile } from './types';

/**
 * Fire-and-forget registration call to record basic live sign-in metadata
 * (name, email, role, provider) in the backend database without ever blocking
 * sign-in or sending any user files, results, or analysis history.
 */
export function registerUserInBackground(profile: UserProfile): void {
  if (profile.mode !== 'live') return;

  const name = profile.name.trim();
  const email = profile.email.trim();
  if (!name || !email) return;

  try {
    if (typeof fetch !== 'function') return;
    void fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email,
        role: profile.role,
        provider: profile.authProvider ?? 'form',
      }),
      keepalive: true,
    }).catch(() => {
      // Never block or disrupt sign-in if the background endpoint is unreachable.
    });
  } catch {
    // Ignore synchronous fetch/environment errors.
  }
}
