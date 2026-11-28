/**
 * Decides whether AutoAnalyst runs in LOCAL mode (downloaded repo on the user's machine)
 * or LIVE mode (public hosted website requiring sign-in).
 *
 * Rules:
 * - Local addresses (`localhost`, `127.0.0.1`, `::1`, `[::1]`, or private home-network IPs
 *   `192.168.x.x`, `10.x.x.x`, `172.16–31.x.x`):
 *   LOCAL mode by default (opens straight into workspace, no sign-in).
 *   `?mode=live` works on local addresses only for developer testing.
 * - Any other hostname (including autooanalyst.vercel.app and any public domain):
 *   ALWAYS LIVE mode (sign-in required). Any `?mode=` query parameter is completely ignored.
 */
function isPrivateNetworkIPv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4) return false;

  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return false;
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 255) return false;
    octets.push(num);
  }

  const [a, b] = octets;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

export function isLocalHostname(
  hostname: string = typeof window !== 'undefined' ? window.location.hostname : ''
): boolean {
  const normalizedHost = hostname.trim().toLowerCase();
  if (
    normalizedHost === 'localhost' ||
    normalizedHost === '127.0.0.1' ||
    normalizedHost === '::1' ||
    normalizedHost === '[::1]'
  ) {
    return true;
  }
  return isPrivateNetworkIPv4(normalizedHost);
}

export function detectLocalMode(
  hostname: string = typeof window !== 'undefined' ? window.location.hostname : '',
  search: string = typeof window !== 'undefined' ? window.location.search : ''
): boolean {
  // Public / non-local hostnames are ALWAYS live mode — never honour query overrides
  if (!isLocalHostname(hostname)) {
    return false;
  }

  // On local addresses only, allow ?mode=live for developer testing
  const params = new URLSearchParams(search);
  const override = params.get('mode')?.trim().toLowerCase();
  if (override === 'live') return false;

  return true;
}
