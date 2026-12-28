'use client';

/**
 * Screen F, More analysis: closed until the user opens it (TSE app_drawdown_ltv_history_screen_spec.md v0.6.0 S2 Layout,
 * SC-DH-03 to 08). The drawdown table, its frequency chart, the margin call statistics and the top-up behaviour.
 */

import React, { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DrawdownAnalysis, DrawdownBin, MarginCallHistory } from '@/application/dtos/screens';
import { NO_VALUE, drawdownBand, formatHours, formatPct } from '@/application/screens/presentation';
import { HistoryPanel } from './HistoryPanel';
import { MarginCallPanels } from './MarginCallPanels';

/** 5-point bins from 0% to 60%, with everything at or above 60% in a last bin (SC-DH-04). */
export function histogram(bins: readonly DrawdownBin[]): { label: string; count: number }[] {
  const rows = Array.from({ length: 13 }, (_, i) => ({ label: i === 12 ? '60%+' : `${i * 5}%`, count: 0 }));
  for (const bin of bins) {
    const index = Math.min(Math.round(bin.lowerPct * 20), 12);
    rows[index].count += bin.count;
  }
  return rows;
}

export interface MoreAnalysisProps {
  readonly drawdowns: DrawdownAnalysis | null;
  readonly drawdownsFailed: boolean;
  readonly calls: MarginCallHistory | null;
  readonly onOpen: (loanId: string) => void;
}

function DrawdownTable({ drawdowns, onOpen }: { drawdowns: DrawdownAnalysis; onOpen: (loanId: string) => void }) {
  const rows = [...drawdowns.loans].sort((a, b) => b.maxDrawdownPct - a.maxDrawdownPct);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead>
          <tr className="text-text-secondary border-b border-border">
            <th className="py-2 pr-3 font-normal">Loan</th>
            <th className="pr-3 font-normal">Asset</th>
            <th className="pr-3 font-normal">Max drawdown</th>
            <th className="pr-3 font-normal">Duration</th>
            <th className="pr-3 font-normal">Recovery</th>
            <th className="pr-3 font-normal">Predicted</th>
            <th className="pr-3 font-normal">Started</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => {
            const band = drawdownBand(d.maxDrawdownPct);
            const aboveModel = d.predictedMaxDrawdownPct !== null && d.maxDrawdownPct > d.predictedMaxDrawdownPct;
            return (
              <tr key={d.loanId} data-testid="drawdown-row" className="border-b border-border/50">
                <td className="py-2 pr-3">
                  <button type="button" onClick={() => onOpen(d.loanId)} className="underline">
                    {d.loanId}
                  </button>
                </td>
                <td className="pr-3">{d.asset}</td>
                <td className="pr-3">
                  <span
                    className="px-2 py-0.5 rounded"
                    style={{ background: aboveModel ? '#f5c842' : band.background, color: aboveModel ? '#000000' : band.text, fontWeight: band.bold ? 700 : 400 }}
                  >
                    {formatPct(d.maxDrawdownPct)}
                  </span>
                </td>
                <td className="pr-3">{formatHours(d.drawdownDurationHours)}</td>
                <td className="pr-3">{formatHours(d.recoveryDurationHours)}</td>
                <td className="pr-3">{d.predictedMaxDrawdownPct === null ? NO_VALUE : formatPct(d.predictedMaxDrawdownPct)}</td>
                <td className="pr-3">{d.drawdownStartDate}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function MoreAnalysis({ drawdowns, drawdownsFailed, calls, onOpen }: MoreAnalysisProps) {
  const [open, setOpen] = useState(false);
  const none = drawdownsFailed ? 'Drawdown figures cannot be read. Try Refresh.' : 'No data matches the selected filters';
  const empty = drawdowns === null || drawdowns.loans.length === 0;
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer text-text-secondary py-1">
        More analysis: drawdowns, cure statistics and top-up behaviour
      </summary>
      {open && (
        <div className="space-y-4 mt-3">
          <div className="grid md:grid-cols-2 gap-4">
            <HistoryPanel title="Drawdown analysis">
              {empty ? <p>{none}</p> : <DrawdownTable drawdowns={drawdowns} onOpen={onOpen} />}
              {drawdowns !== null && drawdowns.loansWithoutPrice.length > 0 && (
                <p className="mt-2 text-xs text-warning">No price, so not included: {drawdowns.loansWithoutPrice.join(', ')}</p>
              )}
            </HistoryPanel>
            <HistoryPanel title="Drawdown frequency">
              {empty ? (
                <p>{none}</p>
              ) : (
                <>
                  <p className="mb-2 text-text-secondary">
                    {drawdowns.periodStart} to {drawdowns.periodEnd}, {drawdowns.loanCount} {drawdowns.loanCount === 1 ? 'loan' : 'loans'}
                  </p>
                  <div style={{ width: '100%', height: 240 }}>
                    <ResponsiveContainer>
                      <BarChart data={histogram(drawdowns.frequency)}>
                        <CartesianGrid stroke="#3a3f4a" strokeDasharray="3 3" />
                        <XAxis dataKey="label" stroke="#a8b2bc" />
                        <YAxis allowDecimals={false} stroke="#a8b2bc" />
                        <Tooltip />
                        <Bar dataKey="count" fill="#4ecdc4" isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  {drawdowns.predicted.length === 0 && (
                    <p className="mt-2 text-xs text-text-muted">No drawdown model in the MVP, so there is no predicted distribution.</p>
                  )}
                </>
              )}
            </HistoryPanel>
          </div>
          <MarginCallPanels history={calls} />
        </div>
      )}
    </details>
  );
}
