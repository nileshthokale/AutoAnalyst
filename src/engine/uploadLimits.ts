import { formatIndianNumber } from './formatters';

export const MOBILE_DETAIL_MAX_ROWS = 30_000;
export const LIVE_PROGRESS_ROW_THRESHOLD = 20_000;

export const MEMORY_SAFETY_ERROR_MESSAGE =
  "This file is too large for this device's browser memory. Try the free local version on a computer, or split the file into smaller parts.";

export class FriendlyFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FriendlyFileError';
  }
}

/**
 * Detect mobile/tablet devices via touch capability AND small viewport/screen width.
 * Desktop laptops (even touch-screen laptops with wide viewports) stay on full-file mode.
 */
export function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;

  const hasTouch =
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
    'ontouchstart' in window ||
    Boolean(window.matchMedia?.('(pointer: coarse)').matches) ||
    Boolean(window.matchMedia?.('(hover: none)').matches);

  const viewportWidth = window.innerWidth || window.screen?.width || 1440;
  const isSmallScreen = viewportWidth <= 1024;

  return hasTouch && isSmallScreen;
}

/**
 * Detect genuine browser memory / allocation failures so we can surface the honest
 * safety-valve message instead of crashing or silently cutting data.
 */
export function isMemoryError(err: unknown): boolean {
  if (err instanceof RangeError) return true;
  if (err instanceof Error) {
    const msg = `${err.name} ${err.message}`.toLowerCase();
    return (
      msg.includes('out of memory') ||
      msg.includes('allocation failed') ||
      msg.includes('array buffer allocation') ||
      msg.includes('invalid string length') ||
      msg.includes('invalid array length') ||
      msg.includes('maximum call stack') ||
      msg.includes('memory')
    );
  }
  return false;
}

/**
 * Exact wording required whenever mobile detail (>30,000 rows) uses a spread sample
 * while Layer 1 headline totals come from the full file.
 */
export function formatMobileSamplingNotice(totalRows: number, sampledRows: number): string {
  return `Totals from all ${formatIndianNumber(totalRows)} rows · Charts and detail from a representative sample of ${formatIndianNumber(sampledRows)} rows (mobile).`;
}
