'use client';

import { Navigation } from '@/components/common/Navigation';
import { MarketDataProvider } from '@/components/common/MarketDataProvider';
import { DemoBanner } from '@/presentation/components/shell/DemoBanner';

/** Demo area (screen register section 2): synthetic data in the browser, no BFF calls, hidden in Production. */
export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <MarketDataProvider>
      <DemoBanner />
      <Navigation />
      <main className="max-w-[2000px] mx-auto p-6">{children}</main>
    </MarketDataProvider>
  );
}
