import React from 'react';

/** Shell spec S7: shown above every demo route, not dismissable. */
export const DEMO_BANNER_TEXT = 'Demo \u2014 synthetic data generated in your browser. Not for decisions.';

export function DemoBanner() {
  return (
    <div role="note" className="bg-warning text-background font-mono text-sm font-bold text-center py-2">
      {DEMO_BANNER_TEXT}
    </div>
  );
}
