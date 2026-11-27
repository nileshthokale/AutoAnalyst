/**
 * Automatically detects whether AutoAnalyst is running locally or on a hosted public domain.
 * - `?mode=local` forces local mode (developer/preview override)
 * - `?mode=live` forces live mode (developer/preview override)
 * - localhost, 127.0.0.1, ::1 => LOCAL mode (no login)
 * - Any other hostname => LIVE mode (sign-in first)
 */
export function detectLocalMode(
  hostname: string = typeof window !== 'undefined' ? window.location.hostname : '',
  search: string = typeof window !== 'undefined' ? window.location.search : ''
): boolean {
  const params = new URLSearchParams(search);
  const override = params.get('mode')?.trim().toLowerCase();
  if (override === 'local') return true;
  if (override === 'live') return false;

  const normalizedHost = hostname.trim().toLowerCase();
  return (
    normalizedHost === 'localhost' ||
    normalizedHost === '127.0.0.1' ||
    normalizedHost === '::1' ||
    normalizedHost === '[::1]'
  );
}

export function getModeOverride(
  search: string = typeof window !== 'undefined' ? window.location.search : ''
): 'local' | 'live' | null {
  const params = new URLSearchParams(search);
  const override = params.get('mode')?.trim().toLowerCase();
  if (override === 'local' || override === 'live') return override;
  return null;
}
