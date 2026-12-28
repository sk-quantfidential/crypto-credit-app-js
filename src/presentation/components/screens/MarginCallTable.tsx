import React from 'react';
import type { MarginCallHistory } from '@/application/dtos/screens';
import { callStyle } from '@/application/screens/marginCalls';
import { NO_VALUE, formatHours, formatPct, formatUsd } from '@/application/screens/presentation';
import { formatTime } from '@/application/screens/timeChart';
import { CALLS_UNREADABLE, HistoryPanel } from './HistoryPanel';

export interface MarginCallTableProps {
  /** Null when the margin call records could not be read (SC-DH-01m). */
  readonly history: MarginCallHistory | null;
}

/** Screen F, margin calls in this period, newest first (SC-DH-05, 01e, 01m). */
export function MarginCallTable({ history }: MarginCallTableProps) {
  const title = 'Margin calls in this period';
  if (history === null) {
    return (
      <HistoryPanel title={title}>
        <p role="status">{CALLS_UNREADABLE}</p>
      </HistoryPanel>
    );
  }
  const calls = [...history.calls].sort((a, b) => Date.parse(b.callDate) - Date.parse(a.callDate));
  return (
    <HistoryPanel title={title} aside={history.totalCalls}>
      {calls.length === 0 ? (
        <p>No margin calls in the selected period</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-text-secondary border-b border-border">
                <th className="py-2 pr-3 font-normal">Issued (UTC)</th>
                <th className="pr-3 font-normal">Loan</th>
                <th className="pr-3 font-normal text-right">LTV at call</th>
                <th className="pr-3 font-normal">Outcome</th>
                <th className="pr-3 font-normal text-right">Time to cure</th>
                <th className="pr-3 font-normal text-right">Asked for</th>
                <th className="pr-3 font-normal text-right">Received</th>
              </tr>
            </thead>
            <tbody>
              {calls.map((c) => {
                const style = callStyle(c);
                return (
                  <tr key={c.callId} data-testid="margin-call-row" className="border-b border-border/50">
                    <td className="py-2 pr-3">{formatTime(c.callDate)}</td>
                    <td className="pr-3">{c.loanId}</td>
                    <td className="pr-3 text-right">{formatPct(c.triggerLtv)}</td>
                    <td className="pr-3">
                      <span style={{ color: style.colour }}>{style.icon}</span> {style.label}
                      {c.needsReview && (
                        <span className="block text-xs text-warning">Made on loan records that were later corrected</span>
                      )}
                    </td>
                    <td className="pr-3 text-right">{c.cureTimeHours === null ? NO_VALUE : formatHours(c.cureTimeHours)}</td>
                    <td className="pr-3 text-right">{formatUsd(c.requiredAmount)}</td>
                    <td className="pr-3 text-right">{formatUsd(c.cureAmount)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </HistoryPanel>
  );
}
