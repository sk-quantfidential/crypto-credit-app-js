import type { NextConfig } from 'next';
import path from 'path';
import { staticSecurityHeaders } from './src/infrastructure/security/security-headers';

const isDev = process.env.NODE_ENV === 'development';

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
};

export default nextConfig;
