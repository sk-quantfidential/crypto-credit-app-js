'use client';

/** Screen F, loan view (TSE app_drawdown_ltv_history_screen_spec.md v0.6.0 SC-DH-01 to 01e, 01g, 01i, 01l, 01m, 11). */

import React, { useState } from 'react';
import type { LtvTimeSeries, MarginCallHistory } from '@/application/dtos/screens';
import {
  basisWords,
  correctionWords,
  distanceWords,
  eventDescription,
  isPast,
  payOutTime,
  shortPrice,
  stepAt,
  tidyQuantity,
} from '@/application/screens/loanHistory';
import { formatPct, formatUsd, regimeLabel } from '@/application/screens/presentation';
import { formatDay, formatTime } from '@/application/screens/timeChart';
import { CALCULATED_TEXT, CALLS_UNREADABLE, HistoryPanel } from './HistoryPanel';
import { LoanHistoryChart } from './LoanHistoryChart';
import { MarginCallTable } from './MarginCallTable';

export interface LoanHistoryViewProps {
  readonly series: LtvTimeSeries;
  /** Null when the portfolio view has not named the borrower. */
  readonly borrower: string | null;
  readonly calls: MarginCallHistory | null;
  readonly domain: readonly [number, number];
  /** The range ends before today, so the figures are of its last point, not of now. */
  readonly past: boolean;
  readonly onBack: () => void;
}

function Figure({ label, children, large = false }: { label: string; children: React.ReactNode; large?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-text-secondary">{label}</dt>
      <dd className={large ? 'text-xl font-bold' : 'font-bold'}>{children}</dd>
    </div>
  );
}

function Chip({ children, warn = false }: { children: React.ReactNode; warn?: boolean }) {
  return (
    <span
      className="text-xs px-2 py-0.5 rounded border"
      style={warn ? { background: '#a12f2f', borderColor: '#a12f2f', color: '#ffffff' } : { borderColor: '#4a5060' }}
    >
      {children}
    </span>
  );
}

/** The details line's labels and values for one point (SC-DH-01l). */
export function pointDetails(series: LtvTimeSeries, index: number): [string, string][] {
  const point = series.series[index];
  const time = Date.parse(point.time);
  // Just before an event the earlier step is still in force.
  const step = stepAt(series.levelSteps, point.point === 'BEFORE_EVENT' ? time - 1 : time);
  return [
    ['LTV', formatPct(point.ltv)],
    ['Distance', distanceWords(point.distancePct)],
    ['Price', shortPrice(point.collateralPrice)],
    ['Collateral', `${tidyQuantity(point.collateralQuantity)} ${series.asset}`],
    ['Balance', formatUsd(point.loanBalance)],
    ...(step === null
      ? []
      : ([
          ['Maintenance price', shortPrice(step.maintenancePrice)],
          ['Liquidation price', shortPrice(step.liquidationPrice)],
        ] as [string, string][])),
  ];
}

function EventsTable({ series }: { series: LtvTimeSeries }) {
  const payOut = payOutTime(series.loanEvents);
  const events = [...series.loanEvents].reverse();
  return (
    <HistoryPanel title="Loan events in this period">
      {events.length === 0 ? (
        <p>No loan events in the selected period</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-text-secondary border-b border-border">
                <th className="py-2 pr-3 font-normal">Took effect (UTC)</th>
                <th className="pr-3 font-normal">Event</th>
                <th className="pr-3 font-normal">Recorded (UTC)</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.eventId} data-testid="loan-event-row" className="border-b border-border/50">
                  <td className="py-2 pr-3">{formatTime(e.effectiveAt)}</td>
                  <td className="pr-3">
                    {eventDescription(e, series.asset, payOut)}
                    {e.corrected && <span className="block text-xs text-warning">{correctionWords(e, series.asset)}</span>}
                  </td>
                  <td className="pr-3">
                    {formatTime(e.recordedAt)}
                    {e.correctedAt !== null && (
                      <span className="block text-xs text-warning">corrected {formatTime(e.correctedAt)}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </HistoryPanel>
  );
}

export function LoanHistoryView({ series, borrower, calls, domain, past, onBack }: LoanHistoryViewProps) {
  const [showRegime, setShowRegime] = useState(false);
  const [showRefund, setShowRefund] = useState(false);
  const [cursor, setCursor] = useState<number | null>(null);
  const points = series.series;
  const latest = points.at(-1) ?? null;
  // A reload can bring fewer points than the cursor's place.
  const shown = cursor !== null && cursor < points.length ? cursor : points.length - 1;
  const point = points[shown] ?? null;
  const details = point === null ? [] : pointDetails(series, shown);
  const step = latest === null ? null : stepAt(series.levelSteps, Date.parse(latest.time));
  const daily = series.interval === '1d';

  return (
    <>
      <HistoryPanel title="LTV and collateral price">
        <nav aria-label="Breadcrumb" className="mb-2">
          <button type="button" onClick={onBack} className="underline">
            Back to Portfolio
          </button>{' '}
          / {series.loanId}
        </nav>
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <h3 className="text-base font-bold" data-testid="loan-title">
            {series.loanId}
            {borrower ? ` ${borrower}` : ''}, {series.asset}
          </h3>
          <Chip>{basisWords(series.ltvBalanceBasis)}</Chip>
          {latest !== null && series.closedAt === null && isPast(latest.distancePct) && <Chip warn>Past Maintenance</Chip>}
        </div>

        {latest === null ? (
          <p>No data matches the selected filters</p>
        ) : (
          <>
            {past && series.closedAt === null && (
              <p className="text-xs text-warning mb-1">Figures at the end of the chosen period, {formatTime(latest.time)} UTC</p>
            )}
            {series.closedAt !== null ? (
              <p className="text-lg font-bold mb-3" data-testid="loan-figures">
                Closed {formatDay(series.closedAt)}
              </p>
            ) : (
              <dl className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 mb-3" data-testid="loan-figures">
                <Figure label="Distance to margin call" large>
                  <span style={isPast(latest.distancePct) ? { color: '#ff6b76' } : undefined}>{distanceWords(latest.distancePct)}</span>
                </Figure>
                <Figure label="LTV">{formatPct(latest.ltv)}</Figure>
                <Figure label="Maintenance / Liquidation">
                  {formatPct(step?.maintenanceMarginLtv ?? null)} / {formatPct(step?.liquidationTriggerLtv ?? null)}
                </Figure>
                <Figure label="Balance">{formatUsd(latest.loanBalance)}</Figure>
                <Figure label="Collateral">
                  {tidyQuantity(latest.collateralQuantity)} {series.asset}
                </Figure>
                <Figure label={past ? 'Price / at Maintenance' : 'Price now / at Maintenance'}>
                  {shortPrice(latest.collateralPrice)} / {step === null ? '' : shortPrice(step.maintenancePrice)}
                </Figure>
              </dl>
            )}

            <div className="flex flex-wrap gap-5 mb-2">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={showRegime} onChange={() => setShowRegime((v) => !v)} />
                Market regime
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={showRefund} onChange={() => setShowRefund((v) => !v)} />
                Refund level
              </label>
            </div>
            {showRegime && (
              <p className="text-xs text-text-secondary mb-2" data-testid="regimes">
                {series.regimePeriods.length === 0
                  ? 'Regime history unavailable'
                  : series.regimePeriods
                      .map((p) => `${regimeLabel(p.regime)} from ${formatDay(p.startDate)}${p.endDate ? ` to ${formatDay(p.endDate)}` : ''}`)
                      .join('; ')}
              </p>
            )}

            {point !== null && (
              <p className="flex flex-wrap gap-x-4 min-h-[3rem] content-start text-text-secondary" data-testid="details">
                <strong className="text-text-primary">
                  {formatTime(point.time)}
                  {point.point === 'BEFORE_EVENT' ? ', before the event' : ''}
                </strong>
                {details.map(([label, value]) => (
                  <span key={label}>
                    {label} <span className="text-text-primary">{value}</span>
                  </span>
                ))}
                {point.calculated && <span className="text-warning">{CALCULATED_TEXT}</span>}
              </p>
            )}
            {!series.marginEventsAvailable && (
              <p role="status" className="text-warning mb-1">
                {CALLS_UNREADABLE}
              </p>
            )}

            <LoanHistoryChart
              series={series}
              domain={domain}
              showRegime={showRegime}
              showRefund={showRefund}
              cursor={cursor !== null && cursor < points.length ? cursor : null}
              onCursor={setCursor}
              cursorText={point === null ? '' : `${formatTime(point.time)}: ${details.map((d) => d.join(' ')).join(', ')}`}
            />

            <ul className="flex flex-wrap gap-x-5 text-xs text-text-secondary mt-1" aria-label="Legend">
              <li>
                {daily
                  ? "Daily close, UTC. The light band reaches each day's highest hourly LTV."
                  : 'Hourly close, UTC.'}
              </li>
              {daily && (
                <li>
                  <span style={{ color: '#ff6b76' }}>{'\u25cf'}</span> Day whose highest LTV passed Maintenance
                </li>
              )}
              <li>
                <span style={{ color: '#4ecdc4' }}>{'\u25b3'}</span> Loan event
              </li>
              <li>
                <span style={{ color: '#4ecdc4' }}>{'\u25b2'}</span> Corrected event
              </li>
              {points.some((p) => p.calculated) && (
                <li data-testid="calculated-legend">
                  <span aria-hidden="true">{'\u2504\u2504'}</span> {CALCULATED_TEXT}
                </li>
              )}
            </ul>
            <details className="mt-2 text-xs text-text-secondary">
              <summary className="cursor-pointer">How to read this</summary>
              <p className="mt-1 max-w-[80ch]">
                The upper chart is the loan balance as a share of the collateral value. A margin call is made when it reaches
                Maintenance. The lower chart is the collateral price, with the prices at which the loan reaches Maintenance
                and Liquidation: a top-up or a repayment moves those lines down, and collateral returned moves them up. Move
                over the charts, or press the left and right arrow keys, to read the values at one time.
              </p>
            </details>
          </>
        )}
      </HistoryPanel>
      <EventsTable series={series} />
      <MarginCallTable history={calls} />
    </>
  );
}
