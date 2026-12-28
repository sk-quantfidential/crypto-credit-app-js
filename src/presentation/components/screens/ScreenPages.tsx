'use client';

/** Route entry points for the MVP screens: each takes the BFF client from the session. */

import { useRouter } from 'next/navigation';
import React, { useMemo } from 'react';
import { BrowserPasskeyAuthenticator } from '@/infrastructure/security/BrowserPasskeyAuthenticator';
import { useSession } from '@/presentation/components/shell/SessionProvider';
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
