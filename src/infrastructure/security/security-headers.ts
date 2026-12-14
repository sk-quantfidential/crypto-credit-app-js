/**
 * Security headers and Content Security Policy for the app (PSAS-TRAD-001 T-01, P9; V-10).
 *
 * - The CSP is per request: a fresh nonce for scripts and Next.js inline styles, set by
 *   `src/proxy.ts`. No third-party origins: fonts are self-hosted by next/font.
 * - `style-src-attr 'unsafe-inline'` is kept because React and Recharts render `style=""`
 *   attributes. Attribute styles cannot run script; scripts stay nonce-only.
 * - `connect-src` allows the app's own origin plus the BFF origin when it is configured
 *   on another host (HTTPS only).
 *
 * Pure functions, no Next.js imports, so they are unit-tested directly.
 */

export interface CspOptions {
  nonce: string;
  isDev: boolean;
  /** Absolute BFF base URL, if the BFF is not served from the app's own origin. */
  apiBaseUrl?: string;
}

function httpsOrigin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.origin : null;
  } catch {
    return null;
  }
}

export function buildContentSecurityPolicy({ nonce, isDev, apiBaseUrl }: CspOptions): string {
  if (!/^[A-Za-z0-9+/=_-]{16,}$/.test(nonce)) {
    throw new Error('CSP nonce must be at least 16 base64 characters');
  }
  const apiOrigin = httpsOrigin(apiBaseUrl);
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // 'unsafe-eval' only in development: React uses eval for dev error stacks.
    'script-src': ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(isDev ? ["'unsafe-eval'"] : [])],
    'style-src': ["'self'", `'nonce-${nonce}'`],
    'style-src-attr': ["'unsafe-inline'"],
    'img-src': ["'self'", 'blob:', 'data:'],
    'font-src': ["'self'"],
    'connect-src': ["'self'", ...(apiOrigin ? [apiOrigin] : [])],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
  };
  const policy = Object.entries(directives).map(([name, values]) => `${name} ${values.join(' ')}`);
  if (!isDev) {
    policy.push('upgrade-insecure-requests');
  }
  return policy.join('; ');
}

/** Static headers sent on every response (set in next.config.ts). */
export function staticSecurityHeaders(isDev: boolean): { key: string; value: string }[] {
  const headers = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'no-referrer' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
    { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
    { key: 'X-DNS-Prefetch-Control', value: 'off' },
  ];
  if (!isDev) {
    // HTTPS is mandatory outside local development (P9).
    headers.push({ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' });
  }
  return headers;
}

/** A fresh, unpredictable nonce for one response. */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}
