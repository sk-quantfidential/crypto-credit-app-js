'use client';

/** Screen F, portfolio view (TSE app_drawdown_ltv_history_screen_spec.md v0.6.0 SC-DH-01h, 01k, 01m, 11). */

import React from 'react';
import type { DrawdownAnalysis, MarginCallHistory, MarginDistanceSeries } from '@/application/dtos/screens';
import { distanceWords, isPast, loanRows, nearestLoan, type LoanRow } from '@/application/screens/loanHistory';
import { NO_VALUE, drawdownBand, formatPct } from '@/application/screens/presentation';
import { formatDay, formatTime } from '@/application/screens/timeChart';
import { CALCULATED_TEXT, HistoryPanel } from './HistoryPanel';
import { MarginCallTable } from './MarginCallTable';
import { MarginDistanceChart } from './MarginDistanceChart';
import { MoreAnalysis } from './MoreAnalysis';

export interface PortfolioHistoryViewProps {
  readonly distance: MarginDistanceSeries;
  readonly drawdowns: DrawdownAnalysis | null;
  /** The drawdown figures could not be read: the rest still shows. */
  readonly drawdownsFailed: boolean;
  readonly calls: MarginCallHistory | null;
  readonly domain: readonly [number, number];
  /** The range or the As known on date ends before today: the figures are of the last point, not of now. */
  readonly past: boolean;
  readonly onOpen: (loanId: string) => void;
}

function DistanceCell({ row }: { row: LoanRow }) {
  const { closedAt, latestDistancePct } = row.line;
  if (closedAt !== null) return <span className="text-text-secondary">Closed {formatDay(closedAt)}</span>;
  if (latestDistancePct === null) return <span className="text-warning">No price</span>;
  const old = row.staleSince && <span className="block text-xs text-warning">last price {formatTime(row.staleSince)}</span>;
  if (!isPast(latestDistancePct)) {
    return (
      <>
        {distanceWords(latestDistancePct)}
        {old}
      </>
    );
  }
  return (
    <>
      <span className="px-2 py-0.5 rounded font-bold" style={{ background: '#a12f2f', color: '#ffffff' }}>
        {distanceWords(latestDistancePct)}
      </span>
      {old}
    </>
  );
}

function DrawdownCell({ ratio }: { ratio: number | null }) {
  if (ratio === null) return <>{NO_VALUE}</>;
  const band = drawdownBand(ratio);
  return (
    <span className="px-2 py-0.5 rounded" style={{ background: band.background, color: band.text, fontWeight: band.bold ? 700 : 400 }}>
      {formatPct(ratio)}
    </span>
  );
}

export function PortfolioHistoryView({ distance, drawdowns, drawdownsFailed, calls, domain, past, onOpen }: PortfolioHistoryViewProps) {
  const { lines } = distance;
  const nearest = nearestLoan(lines);
  const empty = lines.length === 0;
  const nothing = <p>No data matches the selected filters</p>;
  return (
    <>
      <HistoryPanel title="Distance to margin call, by loan">
        {empty ? (
          nothing
        ) : (
          <>
            <p className="text-text-secondary">
              How far the collateral price can fall before each loan reaches Maintenance. Below zero, the loan is past it.
            </p>
            {nearest !== null && nearest.latestDistancePct !== null && (
              <p className="my-2" data-testid="nearest-loan">
                <strong>
                  {nearest.loanId} {nearest.borrower}
                </strong>{' '}
                {isPast(nearest.latestDistancePct) ? (
                  <span style={{ color: '#ff6b76' }}>
                    {past ? 'was' : 'is'} {distanceWords(nearest.latestDistancePct)} its margin call
                  </span>
                ) : (
                  <>
                    {past ? 'was nearest to its margin call: the price could' : 'is nearest to its margin call: the price can'} fall{' '}
                    {distanceWords(nearest.latestDistancePct)}
                  </>
                )}
              </p>
            )}
            <MarginDistanceChart lines={lines} domain={domain} onOpen={onOpen} />
            {lines.some((l) => l.points.some((p) => p.calculated)) && (
              <p className="text-xs text-text-secondary">
                <span aria-hidden="true">{'\u2504\u2504'}</span> {CALCULATED_TEXT}
              </p>
            )}
          </>
        )}
      </HistoryPanel>

      <HistoryPanel title="Loans" aside="Nearest to a margin call first. Click a loan for its history.">
        {empty ? (
          nothing
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-text-secondary border-b border-border">
                  <th className="py-2 pr-3 font-normal">Loan</th>
                  <th className="pr-3 font-normal">Borrower</th>
                  <th className="pr-3 font-normal">Asset</th>
                  <th className="pr-3 font-normal text-right">{past ? 'Distance at end' : 'Distance now'}</th>
                  <th className="pr-3 font-normal text-right">{past ? 'LTV at end' : 'LTV now'}</th>
                  <th className="pr-3 font-normal text-right">Maintenance</th>
                  <th className="pr-3 font-normal text-right">Max price drawdown</th>
                  <th className="pr-3 font-normal text-right">Margin calls</th>
                </tr>
              </thead>
              <tbody>
                {loanRows(lines, drawdowns, calls).map((row) => (
                  <tr
                    key={row.line.loanId}
                    data-testid="loan-row"
                    className="border-b border-border/50 cursor-pointer hover:bg-background-tertiary"
                    onClick={() => onOpen(row.line.loanId)}
                  >
                    <td className="py-2 pr-3">
                      <button type="button" className="underline">
                        {row.line.loanId}
                      </button>
                    </td>
                    <td className="pr-3">{row.line.borrower}</td>
                    <td className="pr-3">{row.line.asset}</td>
                    <td className="pr-3 text-right">
                      <DistanceCell row={row} />
                    </td>
                    <td className="pr-3 text-right">{row.line.closedAt === null ? formatPct(row.line.latestLtv) : NO_VALUE}</td>
                    <td className="pr-3 text-right">{formatPct(row.line.maintenanceMarginLtv)}</td>
                    <td className="pr-3 text-right">
                      {drawdownsFailed ? 'Not known' : <DrawdownCell ratio={row.maxDrawdownPct} />}
                    </td>
                    <td className="pr-3 text-right">{row.marginCalls === null ? 'Not known' : row.marginCalls}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </HistoryPanel>

      <MarginCallTable history={calls} />
      <MoreAnalysis drawdowns={drawdowns} drawdownsFailed={drawdownsFailed} calls={calls} onOpen={onOpen} />
    </>
  );
}
