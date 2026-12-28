import type { Metadata } from 'next';
import { Orbitron, Rajdhani } from 'next/font/google';
import localFont from 'next/font/local';
import { connection } from 'next/server';
import './globals.css';
import { AppShell } from '@/presentation/components/shell/AppShell';
import { SessionProvider } from '@/presentation/components/shell/SessionProvider';

// Self-hosted at build time by next/font, so the browser makes no third-party
// font requests and the CSP can keep font-src 'self' (PSAS V-10).
const rajdhani = Rajdhani({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-rajdhani',
  display: 'swap',
});

const orbitron = Orbitron({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '900'],
  variable: '--font-orbitron',
  display: 'swap',
});

// Digits only (UI standard GUI-03): every digit in the app is drawn in Roboto Mono, where 1 and 7 differ and all digits
// have one width. The range leaves every other character to the fonts above.
const digits = localFont({
  src: './fonts/roboto-mono-digits.woff2',
  weight: '100 700',
  variable: '--font-digits',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+30-39' }],
});

export const metadata: Metadata = {
  title: 'Crypto Credit',
  description: 'Crypto loan risk management and portfolio monitoring',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Per-request rendering, so Next.js can apply the CSP nonce set in src/proxy.ts.
  await connection();
  return (
    <html lang="en" className={`${rajdhani.variable} ${orbitron.variable} ${digits.variable}`}>
      <body>
        <SessionProvider>
          <AppShell>{children}</AppShell>
        </SessionProvider>
      </body>
    </html>
  );
}
