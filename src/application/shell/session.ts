/**
 * Session rules for the app shell (TSE specs/apps/shared/app_shell_screen_spec.md, GUI-02).
 *
 * The browser holds no token. The session cookie is HttpOnly; the shell keeps the BFF's session summary in
 * memory only, and sends its CSRF token on every state-changing request.
 */

export interface SessionSummary {
  readonly userDisplayName: string;
  readonly roles: readonly string[];
  readonly sessionExpiresAt: Date;
  readonly csrfToken: string;
}

/** Warn this long before the session ends (shell spec S5, Stay signed in). */
export const EXPIRY_WARNING_MS = 2 * 60 * 1000;

export const BFF_PREFIX = '/api/v1';

/**
 * A same-origin relative path, or the home path. Mirrors the BFF's own check, so a crafted link cannot send the
 * user to another site after sign-in.
 */
export function safeReturnPath(candidate: string | null | undefined, fallback: string): string {
  if (!candidate || !candidate.startsWith('/') || candidate.startsWith('//') || candidate.includes('\\')) {
    return fallback;
  }
  // Control characters (including CR and LF) are never part of a path the shell links to.
  for (let i = 0; i < candidate.length; i += 1) {
    if (candidate.charCodeAt(i) < 0x20 || candidate.charCodeAt(i) === 0x7f) {
      return fallback;
    }
  }
  return candidate;
}

export function loginUrl(returnTo: string, fallback: string): string {
  return `${BFF_PREFIX}/auth/login?return_to=${encodeURIComponent(safeReturnPath(returnTo, fallback))}`;
}

export function shouldWarnExpiry(expiresAt: Date, now: Date): boolean {
  return expiresAt.getTime() - now.getTime() <= EXPIRY_WARNING_MS;
}

export function hasExpired(expiresAt: Date, now: Date): boolean {
  return expiresAt.getTime() <= now.getTime();
}
