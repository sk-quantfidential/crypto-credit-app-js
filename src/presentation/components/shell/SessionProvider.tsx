'use client';

/**
 * Holds the session for the app shell (GUI-02). In memory only: nothing here touches localStorage,
 * sessionStorage, IndexedDB or document.cookie, and no token ever reaches the browser.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { IBffClient } from '@/application/ports/IBffClient';
import { HOME_PATH, SHELL_SCREEN_ID, type Environment } from '@/application/shell/screenRegister';
import { loginUrl, type SessionSummary } from '@/application/shell/session';
import { FetchBffClient } from '@/infrastructure/bff/FetchBffClient';

/** 'leaving': signed out, and the browser is on its way to the signed-out page or the IdP. */
export type SessionStatus = 'loading' | 'anonymous' | 'authenticated' | 'ended' | 'leaving';

export interface SessionContextValue {
  readonly status: SessionStatus;
  readonly session: SessionSummary | null;
  /** From GetSecurityContext; null until known or when it could not be read. */
  readonly environment: Environment | null;
  readonly client: IBffClient;
  signIn(returnTo: string): void;
  signOut(): Promise<void>;
  staySignedIn(): Promise<void>;
  /** The session ended (expiry seen by the shell, or any BFF call answered UNAUTHENTICATED). */
  endSession(): void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export interface SessionProviderProps {
  readonly children: React.ReactNode;
  /** For tests: a client built with the given UNAUTHENTICATED handler. */
  readonly createClient?: (onUnauthenticated: () => void) => IBffClient;
  /** Full-page navigation (sign-in, IdP end-session). Defaults to window.location.assign. */
  readonly navigate?: (url: string) => void;
}

export function SessionProvider({ children, createClient, navigate }: SessionProviderProps) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [session, setSession] = useState<SessionSummary | null>(null);
  const [environment, setEnvironment] = useState<Environment | null>(null);

  const endSession = useCallback(() => {
    setSession(null);
    setStatus((current) => (current === 'authenticated' ? 'ended' : current));
  }, []);

  const client = useMemo(
    () => (createClient ? createClient(endSession) : new FetchBffClient({ onUnauthenticated: endSession })),
    [createClient, endSession],
  );

  const go = useCallback(
    (url: string) => (navigate ? navigate(url) : window.location.assign(url)),
    [navigate],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const current = await client.getSession();
        if (cancelled) return;
        if (current === null) {
          setStatus('anonymous');
          return;
        }
        setSession(current);
        setStatus('authenticated');
        try {
          const context = await client.getSecurityContext(SHELL_SCREEN_ID);
          if (!cancelled) setEnvironment(context.runtime.environment);
        } catch {
          // Unknown environment: the badge shows UNKNOWN.
        }
      } catch {
        if (!cancelled) setStatus('anonymous');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client]);

  const signIn = useCallback((returnTo: string) => go(loginUrl(returnTo, HOME_PATH)), [go]);

  const signOut = useCallback(async () => {
    const csrf = session?.csrfToken ?? '';
    let endSessionUrl: string | null = null;
    try {
      endSessionUrl = await client.logout(csrf);
    } finally {
      // Clear in-memory state before leaving the page (SC-SH-05), whatever the BFF answered.
      // Not 'anonymous': that would send a protected route to sign-in and cancel this navigation.
      setSession(null);
      setStatus('leaving');
      go(endSessionUrl ?? '/signed-out');
    }
  }, [client, go, session]);

  const staySignedIn = useCallback(async () => {
    const renewed = await client.getSession();
    if (renewed === null) {
      endSession();
      return;
    }
    setSession(renewed);
  }, [client, endSession]);

  const value = useMemo<SessionContextValue>(
    () => ({ status, session, environment, client, signIn, signOut, staySignedIn, endSession }),
    [status, session, environment, client, signIn, signOut, staySignedIn, endSession],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (value === null) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
