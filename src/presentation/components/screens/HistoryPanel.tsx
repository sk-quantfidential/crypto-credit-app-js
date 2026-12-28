import React from 'react';

export interface HistoryPanelProps {
  readonly title: string;
  readonly children: React.ReactNode;
  /** Shown beside the title: a count or a short hint. */
  readonly aside?: React.ReactNode;
  readonly muted?: boolean;
}

/** One panel of Screen F. */
export function HistoryPanel({ title, children, aside, muted = false }: HistoryPanelProps) {
  return (
    <section aria-label={title} className={`bg-background-secondary border border-border rounded p-4 ${muted ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-baseline gap-x-4 mb-3">
        <h2 className="text-sm uppercase tracking-wide text-text-secondary">{title}</h2>
        {aside && <span className="text-xs text-text-secondary">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

export const CALCULATED_TEXT = 'Calculated price: no market price for this time';
/** On the chart, and where the calls would be listed (SC-DH-01m). Either source can fail without the other. */
export const CALLS_NOT_DRAWN = 'Margin call records cannot be read, so no calls are shown';
export const CALLS_UNREADABLE = 'Margin call records cannot be read, so none are listed';
