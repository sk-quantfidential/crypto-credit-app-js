/**
 * Request proxy (Next.js 16 replacement for middleware).
 *
 * Sets a per-request nonce-based Content Security Policy (PSAS-TRAD-001 T-01).
 * Next.js reads the nonce from the request CSP header and applies it to its own
 * scripts and inline styles during server rendering.
 */

import { NextRequest, NextResponse } from 'next/server';
import { buildContentSecurityPolicy, generateNonce } from '@/infrastructure/security/security-headers';

export function proxy(request: NextRequest) {
  const nonce = generateNonce();
  const csp = buildContentSecurityPolicy({
    nonce,
    isDev: process.env.NODE_ENV === 'development',
    apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL,
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
