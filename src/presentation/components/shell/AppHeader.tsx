'use client';

import Link from 'next/link';
import React from 'react';
import { DEMO_PATH, demoAreaAvailable, HOME_PATH, isDemoPath, visibleScreens } from '@/application/shell/screenRegister';
import { EnvironmentBadge } from './EnvironmentBadge';
import { useSession } from './SessionProvider';

export interface AppHeaderProps {
  readonly pathname: string;
  readonly onOpenSecurityContext: () => void;
}

/** Shell header (GUI-02): environment, navigation, user, Security Context control (GUI-01), sign-out. */
export function AppHeader({ pathname, onOpenSecurityContext }: AppHeaderProps) {
  const { session, environment, signOut } = useSession();
  const screens = visibleScreens(session?.roles ?? []);
  const showDemo = demoAreaAvailable(environment);

  const linkClass = (active: boolean) =>
    `px-3 py-2 rounded font-mono text-sm ${
      active ? 'bg-primary text-background font-bold' : 'text-text-secondary hover:text-primary'
    }`;

  return (
    <header className="bg-background-secondary border-b border-border">
      <div className="max-w-[2000px] mx-auto px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href={HOME_PATH} className="text-xl font-mono font-bold text-primary">
            CRYPTO CREDIT
          </Link>
          <EnvironmentBadge environment={environment} />
        </div>
        <nav aria-label="Screens" className="flex items-center gap-1">
          {screens.map((s) => (
            <Link key={s.screenId} href={s.path} className={linkClass(pathname.startsWith(s.path))}>
              {s.name}
            </Link>
          ))}
          {showDemo && (
            <Link href={DEMO_PATH} className={linkClass(isDemoPath(pathname))}>
              Demo
            </Link>
          )}
        </nav>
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
