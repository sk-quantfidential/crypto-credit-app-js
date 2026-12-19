import { describe, expect, it } from '@jest/globals';
import { hasExpired, loginUrl, safeReturnPath, shouldWarnExpiry } from '@/application/shell/session';

describe('session rules', () => {
  it('keeps only same-origin relative return paths', () => {
    expect(safeReturnPath('/history?asset=BTC', '/portfolio')).toBe('/history?asset=BTC');
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil', 'history', '', null, '/a\nb']) {
      expect(safeReturnPath(bad, '/portfolio')).toBe('/portfolio');
    }
  });

  it('builds the BFF sign-in URL with an encoded return path', () => {
    expect(loginUrl('/margin', '/portfolio')).toBe('/api/v1/auth/login?return_to=%2Fmargin');
    expect(loginUrl('//evil', '/portfolio')).toBe('/api/v1/auth/login?return_to=%2Fportfolio');
  });

  it('warns 2 minutes before expiry and ends at expiry', () => {
    const expires = new Date('2026-12-19T12:00:00Z');
    expect(shouldWarnExpiry(expires, new Date('2026-12-19T11:57:59Z'))).toBe(false);
    expect(shouldWarnExpiry(expires, new Date('2026-12-19T11:58:00Z'))).toBe(true);
    expect(hasExpired(expires, new Date('2026-12-19T11:59:59Z'))).toBe(false);
    expect(hasExpired(expires, new Date('2026-12-19T12:00:00Z'))).toBe(true);
  });
});
