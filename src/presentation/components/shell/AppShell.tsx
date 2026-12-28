'use client';

/**
 * Application shell (GUI-02; TSE specs/apps/shared/app_shell_screen_spec.md v0.2.1).
 * Decides, for every route, whether its content may render at all.
 */

import { usePathname } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import { DEFAULT_LAYOUT, listedScreens } from '@/application/shell/navigationLayout';
import { isPublicPath, screenForPath, securityContextScreenId, visibleScreens } from '@/application/shell/screenRegister';
import { clearRetiredBrowserStorage } from '@/infrastructure/persistence/retiredBrowserStorage';
import { AppHeader } from './AppHeader';
import { ArrangeNavigation } from './ArrangeNavigation';
import { ExpiryWarning } from './ExpiryWarning';
import { ScreenNavigation } from './ScreenNavigation';
import { SecurityContextPanel } from './SecurityContextPanel';
import { useSession } from './SessionProvider';
import { NotAuthorised, SessionEnded } from './ShellPages';

export interface AppShellProps {
  readonly children: React.ReactNode;
  /** For tests; the router's pathname otherwise. */
  readonly pathname?: string;
}

export function AppShell({ children, pathname: pathnameOverride }: AppShellProps) {
  const routerPathname = usePathname();
  const pathname = pathnameOverride ?? routerPathname ?? '/';
  const { status, session, signIn } = useSession();
  const [panelOpen, setPanelOpen] = useState(false);
  const [arranging, setArranging] = useState(false);
  // In memory only (SC-SH-14). The shell stays mounted across routes, so the layout lasts until a reload.
  const [layout, setLayout] = useState(DEFAULT_LAYOUT);
  const arrangeControl = useRef<HTMLButtonElement>(null);
  const isPublic = isPublicPath(pathname);

  useEffect(() => clearRetiredBrowserStorage(), []); // SC-SH-15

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
  if (status === 'leaving') return null; // SC-SH-05
  if (status === 'anonymous') {
    return isPublic ? <>{children}</> : null;
  }

  let content: React.ReactNode = children;
  const screen = screenForPath(pathname);
  if (screen && !(session?.roles ?? []).includes(screen.viewRole)) {
    content = <NotAuthorised screenName={screen.name} role={screen.viewRole} />; // SC-SH-03
  }

  const permitted = visibleScreens(session?.roles ?? []);
  const navigation = (
    <ScreenNavigation
      screens={listedScreens(permitted, layout)}
      pathname={pathname}
      position={layout.position}
      collapsed={layout.collapsed}
      onToggleCollapsed={() => setLayout({ ...layout, collapsed: !layout.collapsed })}
      onArrange={() => setArranging(true)}
      arrangeRef={arrangeControl}
    />
  );
  const atTop = layout.position === 'TOP';

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <AppHeader navigation={atTop ? navigation : undefined} onOpenSecurityContext={() => setPanelOpen(true)} />
      <ExpiryWarning />
      <div className="flex flex-col md:flex-row flex-1">
        {!atTop && navigation}
        <div className="flex-1 min-w-0">{content}</div>
      </div>
      {arranging && (
        <ArrangeNavigation
          screens={permitted}
          layout={layout}
          onChange={setLayout}
          onClose={() => {
            setArranging(false);
            // The control may have moved with the navigation since the panel opened, so ask for the current one.
            arrangeControl.current?.focus();
          }}
        />
      )}
      {panelOpen && (
        <SecurityContextPanel screenId={securityContextScreenId(pathname)} onClose={() => setPanelOpen(false)} />
      )}
    </div>
  );
}
