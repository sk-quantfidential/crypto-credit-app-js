import React from 'react';
import type { Environment } from '@/application/shell/screenRegister';

// Shell spec S7: Production and DR red, Staging amber, Development blue.
const STYLES: Record<Environment, string> = {
  PRODUCTION: 'bg-danger text-background',
  DR: 'bg-danger text-background',
  STAGING: 'bg-warning text-background',
  DEVELOPMENT: 'bg-info text-background',
};

export function EnvironmentBadge({ environment }: { environment: Environment | null }) {
  const style = environment ? STYLES[environment] : 'bg-background-tertiary text-text-secondary';
  return (
    <span data-testid="environment-badge" className={`px-2 py-1 rounded font-mono text-xs font-bold ${style}`}>
      {environment ?? 'UNKNOWN'}
    </span>
  );
}
