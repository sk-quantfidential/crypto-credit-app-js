'use client';

/** Route entry points for the MVP screens: each takes the BFF client from the session. */

import { useRouter, useSearchParams } from 'next/navigation';
import React, { useMemo, useState } from 'react';
import { BrowserPasskeyAuthenticator } from '@/infrastructure/security/BrowserPasskeyAuthenticator';
import { useSession } from '@/presentation/components/shell/SessionProvider';
import { AssetChartScreen } from './AssetChartScreen';
import { DrawdownHistoryScreen } from './DrawdownHistoryScreen';
import { LtvLimitsScreen } from './LtvLimitsScreen';
import { chartPath } from './MarketPricesPanel';
import { PortfolioSecurednessScreen } from './PortfolioSecurednessScreen';

export function PortfolioSecurednessPage() {
  const { client, session } = useSession();
  const router = useRouter();
  return (
    <PortfolioSecurednessScreen
      client={client}
      csrfToken={session?.csrfToken ?? ''}
      onOpenChart={(symbol) => router.push(chartPath(symbol))}
    />
  );
}

/** Another asset is another page: `key` in the route gives each its own. */
export function AssetChartPage({ symbol }: { symbol: string }) {
  const { client, session } = useSession();
  const router = useRouter();
  const [opened] = useState(useSearchParams().toString());
  const address = (path: string, query: string) => (query === '' ? path : `${path}?${query}`);
  return (
    <AssetChartScreen
      client={client}
      symbol={symbol}
      query={opened}
      // Only the address changes: the view is already on the screen, so no new page is asked for.
      onQuery={(query) => window.history.replaceState(null, '', address(chartPath(symbol), query))}
      onOpenAsset={(next, query) => router.push(address(chartPath(next), query))}
      seesLoans={session?.roles.includes('risk.portfolio.read') ?? false}
    />
  );
}

export function DrawdownHistoryPage() {
  const { client } = useSession();
  return <DrawdownHistoryScreen client={client} />;
}

export function LtvLimitsPage() {
  const { client, session } = useSession();
  const passkeys = useMemo(() => new BrowserPasskeyAuthenticator(), []);
  return (
    <LtvLimitsScreen
      client={client}
      csrfToken={session?.csrfToken ?? ''}
      passkeys={passkeys}
      navigate={(url) => window.location.assign(url)}
    />
  );
}
