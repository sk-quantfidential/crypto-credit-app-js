'use client';

import Link from 'next/link';
import React from 'react';
import { HOME_PATH } from '@/application/shell/screenRegister';
import { EnvironmentBadge } from './EnvironmentBadge';
import { useSession } from './SessionProvider';

export interface AppHeaderProps {
  /** The screen navigation, when the user's layout puts it at the top. */
  readonly navigation?: React.ReactNode;
  readonly onOpenSecurityContext: () => void;
}

/** Shell header (GUI-02): environment, navigation, user, Security Context control (GUI-01), sign-out. */
export function AppHeader({ navigation, onOpenSecurityContext }: AppHeaderProps) {
  const { session, environment, signOut } = useSession();

  return (
    <header className="bg-background-secondary border-b border-border">
      <div className="px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href={HOME_PATH} className="text-xl font-mono font-bold text-primary">
            CRYPTO CREDIT
          </Link>
          <EnvironmentBadge environment={environment} />
        </div>
        {navigation}
        <div className="flex items-center gap-3 font-mono text-sm">
          <span className="text-text-secondary">{session?.userDisplayName}</span>
          <button type="button" onClick={onOpenSecurityContext} className="text-text-secondary hover:text-primary">
            Security Context
          </button>
          <button type="button" onClick={() => void signOut()} className="text-text-secondary hover:text-primary">
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
