'use client';

/**
 * Screen F Panels 3 and 4: margin call statistics and collateral top-up behaviour, in More analysis (TSE
 * app_drawdown_ltv_history_screen_spec.md v0.6.0 SC-DH-05 to 08; BFF spec v0.8.0 GetMarginCallHistory). The calls are
 * the Margin Monitor's records.
 */

import React from 'react';
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MarginCallHistory } from '@/application/dtos/screens';
import { formatPct, formatUsd } from '@/application/screens/presentation';
import {
  OUTCOME_STYLE,
  SEGMENT_LABEL,
  callStyle,
  cureAxisMax,
  cureHistogram,
  formatCureHours,
  rateLines,
  timelinePosition,
} from '@/application/screens/marginCalls';
import { CALLS_UNREADABLE, HistoryPanel } from './HistoryPanel';

export interface MarginCallPanelsProps {
  /** Null when the margin call records could not be read. */
  readonly history: MarginCallHistory | null;
}

function Timeline({ history }: { history: MarginCallHistory }) {
  return (
    <div className="relative h-10 border-b border-border my-3" data-testid="margin-call-timeline">
      {history.calls.map((c) => {
        const style = callStyle(c);
        const left = timelinePosition(c.callDate, history.periodStart, history.periodEnd) * 100;
        const tip =
          `${c.loanId}, trigger LTV ${formatPct(c.triggerLtv)}, cure time ${formatCureHours(c.cureTimeHours)}, ` +
          style.label;
        return (
          <span
            key={c.callId}
            role="img"
            aria-label={tip}
            title={tip}
            data-testid="margin-call-marker"
            data-outcome={c.outcome}
            data-hollow={style.hollow ? 'true' : 'false'}
            className="absolute bottom-0 w-3 h-3 rounded-full -translate-x-1/2 border-2"
            style={{
              left: `${left}%`,
              borderColor: style.colour,
              backgroundColor: style.hollow ? undefined : style.colour,
            }}
          />
        );
      })}
    </div>
  );
}

export function MarginCallPanels({ history }: MarginCallPanelsProps) {
  if (history === null) {
    return (
      <div className="grid md:grid-cols-2 gap-4">
        <HistoryPanel title="Margin call statistics">
          <p>{CALLS_UNREADABLE}</p>
        </HistoryPanel>
        <HistoryPanel title="Collateral top-up behaviour">
          <p>{CALLS_UNREADABLE}</p>
        </HistoryPanel>
      </div>
    );
  }

  const { summary } = history;
  const deadline = summary.policyCureDeadlineHours;
  const median = summary.medianCureTimeHours;
  return (
    <div className="grid md:grid-cols-2 gap-4">
      <HistoryPanel title="Margin call statistics">
        {history.totalCalls === 0 ? (
          <p>No margin calls in the selected period</p>
        ) : (
          <>
            <p className="text-text-secondary">
              {history.totalCalls} margin {history.totalCalls === 1 ? 'call' : 'calls'}, {history.periodStart} to{' '}
              {history.periodEnd}
            </p>
            <Timeline history={history} />
            <ul className="flex flex-wrap gap-3 text-xs mb-3" aria-label="Outcome legend">
              {Object.entries(OUTCOME_STYLE).map(([outcome, style]) => (
                <li key={outcome} style={{ color: style.colour }}>
                  {style.icon} {style.label}
                </li>
              ))}
            </ul>
            <ul data-testid="cure-rates" className="mb-3 space-y-0.5">
              {rateLines(summary, history.totalCalls).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {history.cureTimeDistribution.length === 0 ? (
              <p className="text-text-muted">No cured calls, so no cure time distribution.</p>
            ) : (
              <div style={{ width: '100%', height: 200 }} data-testid="cure-time-histogram">
                <ResponsiveContainer>
                  <BarChart data={cureHistogram(history.cureTimeDistribution)}>
                    <CartesianGrid stroke="#3a3f4a" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="centre"
                      type="number"
                      domain={[0, cureAxisMax(history.cureTimeDistribution, deadline)]}
                      stroke="#a8b2bc"
                      tickFormatter={(v: number) => `${v}h`}
                    />
                    <YAxis allowDecimals={false} stroke="#a8b2bc" />
                    <Tooltip />
                    <Bar dataKey="count" fill="#4ecdc4" barSize={14} isAnimationActive={false} />
                    {deadline !== null && (
                      <ReferenceLine
                        x={deadline}
                        stroke="#e74c3c"
                        strokeDasharray="6 4"
                        label={{ value: 'Cure deadline', position: 'top', fill: '#e74c3c', fontSize: 11 }}
                      />
                    )}
                    {median !== null && (
                      <ReferenceLine
                        x={median}
                        stroke="#e8ecf0"
                        label={{ value: `Median ${formatCureHours(median)}`, position: 'insideTopRight', fill: '#e8ecf0', fontSize: 11 }}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="text-xs text-text-muted mt-2" data-testid="cure-notes">
              Median cure time {formatCureHours(median)}; policy cure deadline{' '}
              {deadline === null ? 'differs by loan' : formatCureHours(deadline)}. A call is cured only when received
              collateral brings LTV back to Initial.
            </p>
          </>
        )}
      </HistoryPanel>
      <HistoryPanel title="Collateral top-up behaviour">
        {history.borrowerSegments.length === 0 ? (
          <p>No borrower behaviour in the selected period</p>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="text-text-secondary border-b border-border">
                <th className="py-2 pr-3 font-normal">Segment</th>
                <th className="pr-3 font-normal">Borrowers</th>
                <th className="pr-3 font-normal">Avg cure time</th>
                <th className="pr-3 font-normal">Avg top-up</th>
              </tr>
            </thead>
            <tbody>
              {history.borrowerSegments.map((g) => (
                <tr key={g.segment} data-testid="segment-row" className="border-b border-border/50" title={g.description}>
                  <td className="py-2 pr-3">{SEGMENT_LABEL[g.segment]}</td>
                  <td className="pr-3">{g.borrowerCount}</td>
                  <td className="pr-3">{formatCureHours(g.avgCureTimeHours)}</td>
                  <td className="pr-3">{g.avgTopupAmount === null ? '\u2014' : formatUsd(g.avgTopupAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </HistoryPanel>
    </div>
  );
}
