import type { NextConfig } from 'next';
import path from 'path';
import { staticSecurityHeaders } from './src/infrastructure/security/security-headers';

const isDev = process.env.NODE_ENV === 'development';

// Where the BFF runs when it is not behind the same ingress as the app (local development). The browser still
// talks only to the app's own origin under /api/v1, so the BFF's __Host- session cookie stays first-party.
const bffOrigin = process.env.CCR_APP_BFF_ORIGIN;

const nextConfig: NextConfig = {
  // Explicitly set workspace root to this directory.
  // Prevents Next.js from incorrectly detecting parent directory lockfiles.
  outputFileTracingRoot: path.join(__dirname),
  // Do not advertise the framework (PSAS P9 hardening).
  poweredByHeader: false,
  // Static security headers on every route. The CSP is per request, in src/proxy.ts.
  async headers() {
    return [{ source: '/:path*', headers: staticSecurityHeaders(isDev) }];
  },
  // The proof-of-concept pages moved to the demo area (app-shell milestone).
  async redirects() {
    return [
      { source: '/dashboard', destination: '/demo', permanent: false },
      { source: '/dashboard/:path*', destination: '/demo/:path*', permanent: false },
    ];
  },
  async rewrites() {
    if (!bffOrigin) return [];
    if (!isDev && !bffOrigin.startsWith('https://')) {
      throw new Error('CCR_APP_BFF_ORIGIN must use https outside development (PSAS P9)');
    }
    return [{ source: '/api/v1/:path*', destination: `${bffOrigin}/api/v1/:path*` }];
  },
};

export default nextConfig;
