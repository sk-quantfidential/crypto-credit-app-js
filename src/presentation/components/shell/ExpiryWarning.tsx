'use client';

import React, { useEffect, useState } from 'react';
import { hasExpired, shouldWarnExpiry } from '@/application/shell/session';
import { useSession } from './SessionProvider';

const CHECK_INTERVAL_MS = 15_000;

const systemNow = () => new Date();

/** Shell spec S5 Stay signed in: warn 2 minutes before the session ends; end it when it has. */
export function ExpiryWarning({ now = systemNow }: { now?: () => Date }) {
  const { session, staySignedIn, endSession } = useSession();
  const [warn, setWarn] = useState(false);

  useEffect(() => {
    if (!session) return undefined;
    const check = () => {
      const current = now();
      if (hasExpired(session.sessionExpiresAt, current)) {
        endSession();
        return;
      }
      setWarn(shouldWarnExpiry(session.sessionExpiresAt, current));
    };
    check();
    const interval = setInterval(check, CHECK_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [session, now, endSession]);

  if (!session || !warn) return null;
  return (
    <div role="alert" className="bg-warning text-background font-mono text-sm text-center py-2">
      Your session ends soon.{' '}
      <button type="button" className="underline font-bold" onClick={() => void staySignedIn()}>
        Stay signed in
      </button>
    </div>
  );
}
