import type { AnalysisReport } from './types';

/**
 * Guests on the live site may generate read-only share links for built-in Sample
 * reports without signing in, while non-sample reports remain sign-in-gated.
 * Downloads and exports stay sign-in-gated separately for all guest reports.
 */
export function shouldRequireSignInForShare(
  isGuestMode: boolean,
  fileFormat: AnalysisReport['fileFormat']
): boolean {
  return Boolean(isGuestMode && fileFormat !== 'Sample');
}
