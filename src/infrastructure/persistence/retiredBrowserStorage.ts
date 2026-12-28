/**
 * Entries the old proof of concept left in users' browsers (shell spec v0.2.0 S3 "Retired browser storage").
 * The app keeps nothing in browser storage now, so these are deleted when it loads (SC-SH-15).
 */
export const RETIRED_STORAGE_KEYS: readonly string[] = [
  'risk-engine:portfolio',
  'risk-engine:loans',
  'risk-engine:risk-capital',
  'risk-engine:last-updated',
];

export function clearRetiredBrowserStorage(): void {
  try {
    RETIRED_STORAGE_KEYS.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Storage is blocked in this browser, so there is nothing to clear.
  }
}
