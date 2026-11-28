/**
 * Decides whether AutoAnalyst runs in LOCAL mode (downloaded repo on the user's machine)
 * or LIVE mode (public hosted website requiring sign-in).
 *
 * Rules:
 * - Non-localhost hostnames (including autooanalyst.vercel.app and any public domain):
 *   ALWAYS LIVE mode (sign-in required). Any `?mode=` query parameter is completely ignored.
 * - Localhost hostnames (`localhost`, `127.0.0.1`, `::1`, `[::1]`):
 *   LOCAL mode by default (no sign-in). `?mode=live` works on localhost only for developer testing.
 */
export function isLocalHostname(
  hostname: string = typeof window !== 'undefined' ? window.location.hostname : ''
): boolean {
  const normalizedHost = hostname.trim().toLowerCase();
  return (
    normalizedHost === 'localhost' ||
    normalizedHost === '127.0.0.1' ||
    normalizedHost === '::1' ||
    normalizedHost === '[::1]'
  );
}

export function detectLocalMode(
  hostname: string = typeof window !== 'undefined' ? window.location.hostname : '',
  search: string = typeof window !== 'undefined' ? window.location.search : ''
): boolean {
  // Public / non-localhost hostnames are ALWAYS live mode — never honour query overrides
  if (!isLocalHostname(hostname)) {
    return false;
  }

  // On localhost only, allow ?mode=live for developer testing
  const params = new URLSearchParams(search);
  const override = params.get('mode')?.trim().toLowerCase();
  if (override === 'live') return false;

  return true;
}
