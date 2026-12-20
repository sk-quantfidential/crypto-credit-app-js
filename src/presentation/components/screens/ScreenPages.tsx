'use client';

/** Route entry points for the MVP screens: each takes the BFF client from the session. */

import React from 'react';
import { useSession } from '@/presentation/components/shell/SessionProvider';
import { DrawdownHistoryScreen } from './DrawdownHistoryScreen';
import { PortfolioSecurednessScreen } from './PortfolioSecurednessScreen';

export function PortfolioSecurednessPage() {
  const { client } = useSession();
  return <PortfolioSecurednessScreen client={client} />;
}

export function DrawdownHistoryPage() {
  const { client } = useSession();
  return <DrawdownHistoryScreen client={client} />;
}
