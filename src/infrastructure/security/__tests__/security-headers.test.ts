/**
 * Security headers and CSP (PSAS-TRAD-001 T-01, P9; validation finding V-10)
 */

import { describe, it, expect } from '@jest/globals';
import {
  buildContentSecurityPolicy,
  generateNonce,
  staticSecurityHeaders,
} from '@/infrastructure/security/security-headers';

const NONCE = 'AAAAAAAAAAAAAAAAAAAAAA==';

function directives(csp: string): Record<string, string[]> {
  return Object.fromEntries(
    csp.split(';').map((part) => {
      const [name, ...values] = part.trim().split(/\s+/);
      return [name, values];
    })
  );
}

describe('buildContentSecurityPolicy', () => {
  it('allows scripts only by nonce in production, with no unsafe-inline or unsafe-eval', () => {
    const d = directives(buildContentSecurityPolicy({ nonce: NONCE, isDev: false }));
    expect(d['script-src']).toEqual(["'self'", `'nonce-${NONCE}'`, "'strict-dynamic'"]);
    expect(d['script-src']).not.toContain("'unsafe-inline'");
    expect(d['script-src']).not.toContain("'unsafe-eval'");
  });

  it('adds unsafe-eval only in development', () => {
    const d = directives(buildContentSecurityPolicy({ nonce: NONCE, isDev: true }));
    expect(d['script-src']).toContain("'unsafe-eval'");
    expect(d['upgrade-insecure-requests']).toBeUndefined();
  });

  it('blocks framing, plugins and third-party fonts', () => {
    const d = directives(buildContentSecurityPolicy({ nonce: NONCE, isDev: false }));
    expect(d['frame-ancestors']).toEqual(["'none'"]);
    expect(d['object-src']).toEqual(["'none'"]);
    expect(d['font-src']).toEqual(["'self'"]);
    expect(d['default-src']).toEqual(["'self'"]);
    expect(d['upgrade-insecure-requests']).toEqual([]);
  });

  it('adds an HTTPS BFF origin to connect-src, and ignores a plain-http one', () => {
    const https = directives(
      buildContentSecurityPolicy({ nonce: NONCE, isDev: false, apiBaseUrl: 'https://bff.example.com/api/v1' })
    );
    expect(https['connect-src']).toEqual(["'self'", 'https://bff.example.com']);

    const http = directives(
      buildContentSecurityPolicy({ nonce: NONCE, isDev: false, apiBaseUrl: 'http://bff.example.com' })
    );
    expect(http['connect-src']).toEqual(["'self'"]);
  });

  it('rejects a weak or malformed nonce', () => {
    expect(() => buildContentSecurityPolicy({ nonce: 'abc', isDev: false })).toThrow();
    expect(() => buildContentSecurityPolicy({ nonce: "x'; script-src *", isDev: false })).toThrow();
  });
});

describe('generateNonce', () => {
  it('returns a fresh 128-bit base64 value each time', () => {
    const a = generateNonce();
    const b = generateNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(a).not.toBe(b);
  });
});

describe('staticSecurityHeaders', () => {
  const toMap = (isDev: boolean) =>
    Object.fromEntries(staticSecurityHeaders(isDev).map(({ key, value }) => [key, value]));

  it('sets the baseline hardening headers', () => {
    const h = toMap(false);
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['X-Frame-Options']).toBe('DENY');
    expect(h['Referrer-Policy']).toBe('no-referrer');
    expect(h['Cross-Origin-Opener-Policy']).toBe('same-origin');
    expect(h['Permissions-Policy']).toContain('camera=()');
  });

  it('sets HSTS outside development only', () => {
    expect(toMap(false)['Strict-Transport-Security']).toMatch(/max-age=\d+/);
    expect(toMap(true)['Strict-Transport-Security']).toBeUndefined();
  });
});
