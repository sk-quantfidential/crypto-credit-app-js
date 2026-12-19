'use client';

/**
 * Application shell (GUI-02; TSE specs/apps/shared/app_shell_screen_spec.md v0.1.1).
 * Decides, for every route, whether its content may render at all.
 */

import { usePathname } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import {
  demoAreaAvailable,
  isDemoPath,
  isPublicPath,
  screenForPath,
  securityContextScreenId,
} from '@/application/shell/screenRegister';
import { AppHeader } from './AppHeader';
import { ExpiryWarning } from './ExpiryWarning';
import { SecurityContextPanel } from './SecurityContextPanel';
import { useSession } from './SessionProvider';
import { NotAuthorised, NotFound, SessionEnded } from './ShellPages';

export interface AppShellProps {
  readonly children: React.ReactNode;
  /** For tests; the router's pathname otherwise. */
  readonly pathname?: string;
}

export function AppShell({ children, pathname: pathnameOverride }: AppShellProps) {
  const routerPathname = usePathname();
  const pathname = pathnameOverride ?? routerPathname ?? '/';
  const { status, session, environment, signIn } = useSession();
  const [panelOpen, setPanelOpen] = useState(false);
  const isPublic = isPublicPath(pathname);

  // SC-SH-01: no session on a protected route -> straight to sign-in, nothing rendered.
  useEffect(() => {
    if (status === 'anonymous' && !isPublic) signIn(pathname);
  }, [status, isPublic, pathname, signIn]);

  if (status === 'loading') {
    return <p className="mt-16 text-center font-mono text-text-secondary">Checking your session{'\u2026'}</p>;
  }
  if (status === 'ended') {
    return <SessionEnded onSignIn={() => signIn(pathname)} />;
  }
  if (status === 'anonymous') {
    return isPublic ? <>{children}</> : null;
  }

  let content: React.ReactNode = children;
  const screen = screenForPath(pathname);
  if (isDemoPath(pathname) && !demoAreaAvailable(environment)) {
    content = <NotFound />; // SC-SH-07
  } else if (screen && !(session?.roles ?? []).includes(screen.viewRole)) {
    content = <NotAuthorised screenName={screen.name} role={screen.viewRole} />; // SC-SH-03
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader pathname={pathname} onOpenSecurityContext={() => setPanelOpen(true)} />
      <ExpiryWarning />
      {content}
      {panelOpen && (
        <SecurityContextPanel screenId={securityContextScreenId(pathname)} onClose={() => setPanelOpen(false)} />
      )}
    </div>
  );
}
