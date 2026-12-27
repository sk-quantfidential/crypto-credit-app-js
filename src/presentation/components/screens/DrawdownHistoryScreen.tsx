'use client';

/**
 * Screen F, Drawdown & LTV History (TSE app_drawdown_ltv_history_screen_spec.md v0.4.1; BFF spec v0.5.0;
 * MVP rules app_mvp_bff_endpoints.md v0.2.7 sections 4, 7.3 and 7.4).
 *
 * Read-only and historic: no auto-poll. Panels 1 to 4 (LTV time series with margin call markers, drawdown analysis,
 * margin call history, top-up behaviour) are served; model validation is outside the MVP slice.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  COLLATERAL_ASSETS,
  type CollateralAsset,
  type DrawdownAnalysis,
  type DrawdownBin,
  type LtvTimeSeries,
} from '@/application/dtos/screens';
import { BffError, type IBffClient } from '@/application/ports/IBffClient';
import {
  NO_VALUE,
  dataAsOf,
  defaultRange,
  drawdownBand,
  formatHours,
  formatPct,
  regimeLabel,
  validateRange,
} from '@/application/screens/presentation';
import { OUTCOME_STYLE } from '@/application/screens/marginCalls';
import { MarginCallPanels } from './MarginCallPanels';

export const HISTORY_NOTE =
  'Historical analysis is based on end-of-day snapshots. Intraday events are captured in the margin call timeline but ' +
  'not in the LTV time series.';

const REGIME_FILL: Record<string, { colour: string; opacity: number }> = {
  normal: { colour: '#27ae60', opacity: 0.08 },
  stress: { colour: '#f39c12', opacity: 0.1 },
  severe_stress: { colour: '#e74c3c', opacity: 0.12 },
};

const LEVEL_LINES = [
  { key: 'initialLtv', label: 'Initial LTV', colour: '#27ae60', width: 1 },
  { key: 'maintenanceMarginLtv', label: 'Maintenance (margin call)', colour: '#e67e22', width: 1 },
  { key: 'liquidationTriggerLtv', label: 'Liquidation', colour: '#e74c3c', width: 2 },
] as const;

export interface DrawdownHistoryScreenProps {
  readonly client: IBffClient;
  readonly now?: () => Date;
}

interface Filters {
  readonly startDate: string;
  readonly endDate: string;
  readonly asset: CollateralAsset | null;
  readonly loanId: string | null;
  readonly regimeOverlay: boolean;
}

type Problem = { kind: 'forbidden' } | { kind: 'error'; message: string } | { kind: 'no-data' };

/** 5-point bins from 0% to 60%, with everything at or above 60% in a last bin (SC-DH-04). */
export function histogram(bins: readonly DrawdownBin[]): { label: string; count: number }[] {
  const rows = Array.from({ length: 13 }, (_, i) => ({ label: i === 12 ? '60%+' : `${i * 5}%`, count: 0 }));
  for (const bin of bins) {
    const index = Math.min(Math.round(bin.lowerPct * 20), 12);
    rows[index].count += bin.count;
  }
  return rows;
}

function problemOf(error: unknown): Problem | null {
  if (error instanceof BffError && error.forbidden) return { kind: 'forbidden' };
  if (error instanceof BffError && error.error === 'NO_DATA_FOR_PERIOD') return { kind: 'no-data' };
  if (error instanceof BffError && error.unauthenticated) return null;
  return { kind: 'error', message: error instanceof Error ? error.message : 'Request failed' };
}

function Panel({ title, children, muted = false }: { title: string; children: React.ReactNode; muted?: boolean }) {
  return (
    <section aria-label={title} className={`bg-background-secondary border border-border rounded p-4 ${muted ? 'opacity-60' : ''}`}>
      <h2 className="text-sm uppercase tracking-wide text-text-secondary mb-3">{title}</h2>
      {children}
    </section>
  );
}

export function DrawdownHistoryScreen({ client, now = () => new Date() }: DrawdownHistoryScreenProps) {
  const [filters, setFilters] = useState<Filters>(() => ({
    ...defaultRange(now()),
    asset: null,
    loanId: null,
    regimeOverlay: true,
  }));
  const [startInput, setStartInput] = useState(filters.startDate);
  const [endInput, setEndInput] = useState(filters.endDate);
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [ltv, setLtv] = useState<LtvTimeSeries | null>(null);
  const [drawdowns, setDrawdowns] = useState<DrawdownAnalysis | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [reload, setReload] = useState(0);
  const [asOfNow, setAsOfNow] = useState<Date | null>(null);

  const load = useCallback(
    async (current: Filters, signal: AbortSignal) => {
      const range = { startDate: current.startDate, endDate: current.endDate };
      const asset = current.asset ?? undefined;
      const [series, analysis] = await Promise.allSettled([
        client.getLtvTimeSeries(
          { ...range, loanId: current.loanId ?? undefined, asset, includeRegimeOverlay: current.regimeOverlay },
          signal,
        ),
        client.getDrawdownAnalysis({ ...range, asset }, signal),
      ]);
      if (signal.aborted) return;
      const failure = [series, analysis].find((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (failure) {
        const next = problemOf(failure.reason);
        if (next?.kind === 'no-data') {
          setLtv(null);
          setDrawdowns(null);
        }
        // SC-DH-17: otherwise what was shown stays shown.
        setProblem(next);
      } else {
        setProblem(null);
        setLtv(series.status === 'fulfilled' ? series.value : null);
        setDrawdowns(analysis.status === 'fulfilled' ? analysis.value : null);
      }
      setAsOfNow(now());
      setLoaded(true);
    },
    [client, now],
  );

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => load(filters, controller.signal));
    return () => controller.abort();
  }, [load, filters, reload]);

  const applyRange = (e: React.FormEvent) => {
    e.preventDefault();
    const error = validateRange(startInput, endInput, now());
    setRangeError(error);
    if (error === null) setFilters((f) => ({ ...f, startDate: startInput, endDate: endInput }));
  };

  if (problem?.kind === 'forbidden') {
    return (
      <p role="alert" className="mt-16 text-center font-mono text-text-primary">
        Insufficient permissions to view loan performance data
      </p>
    );
  }
  if (!loaded) {
    return <p className="mt-16 text-center font-mono text-text-secondary">Loading history{'\u2026'}</p>;
  }

  const asOf = dataAsOf(ltv?.lastSnapshotTimestamp ?? null, asOfNow ?? now());
  const sortedDrawdowns = [...(drawdowns?.loans ?? [])].sort((a, b) => b.maxDrawdownPct - a.maxDrawdownPct);
  const chartData = (ltv?.series ?? []).map((p) => ({ date: p.date, ltv: p.ltv }));
  const highest = Math.max(
    ...(ltv ? [ltv.marginLevels.liquidationTriggerLtv, ...chartData.map((p) => p.ltv)] : [1]),
  );
  const noData = problem?.kind === 'no-data';

  return (
    <div className="max-w-[1600px] mx-auto p-4 font-mono text-sm text-text-primary space-y-4">
      <header className="flex flex-wrap items-center gap-4">
        <h1 className="text-xl">Drawdown &amp; LTV History</h1>
        <span data-testid="as-of" data-freshness={asOf.freshness} className={asOf.freshness === 'fresh' ? 'text-primary' : 'text-warning'}>
          {asOf.text}
        </span>
        <button type="button" onClick={() => setReload((n) => n + 1)} className="px-3 py-1 rounded border border-border">
          Refresh
        </button>
      </header>

      <form onSubmit={applyRange} className="flex flex-wrap items-end gap-3" aria-label="Filters">
        <label className="flex flex-col">
          Start date
          <input type="date" aria-label="Start date" value={startInput} onChange={(e) => setStartInput(e.target.value)} className="bg-background-tertiary border border-border rounded px-2 py-1" />
        </label>
        <label className="flex flex-col">
          End date
          <input type="date" aria-label="End date" value={endInput} onChange={(e) => setEndInput(e.target.value)} className="bg-background-tertiary border border-border rounded px-2 py-1" />
        </label>
        <button type="submit" className="px-3 py-1 rounded bg-primary text-background font-bold">
          Apply
        </button>
        <label className="flex flex-col">
          Asset
          <select
            aria-label="Asset"
            value={filters.asset ?? 'ALL'}
            onChange={(e) =>
              setFilters((f) => ({ ...f, loanId: null, asset: e.target.value === 'ALL' ? null : (e.target.value as CollateralAsset) }))
            }
            className="bg-background-tertiary border border-border rounded px-2 py-1"
          >
            <option value="ALL">All assets</option>
            {COLLATERAL_ASSETS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={filters.regimeOverlay} onChange={() => setFilters((f) => ({ ...f, regimeOverlay: !f.regimeOverlay }))} />
          Show regime overlay
        </label>
        {rangeError && (
          <p role="alert" className="text-danger">
            {rangeError}
          </p>
        )}
      </form>

      {problem?.kind === 'error' && (
        <div role="alert" className="bg-danger text-white rounded px-3 py-2 flex items-center gap-3">
          Data Load Error
          <button type="button" onClick={() => setReload((n) => n + 1)} className="px-2 py-0.5 rounded border border-white">
            Retry
          </button>
        </div>
      )}

      <Panel title="LTV time series">
        {filters.loanId && (
          <nav aria-label="Breadcrumb" className="mb-2">
            <button type="button" onClick={() => setFilters((f) => ({ ...f, loanId: null }))} className="underline">
              Back to Portfolio
            </button>{' '}
            / {filters.loanId}
          </nav>
        )}
        {noData || ltv === null ? (
          <p>No data matches the selected filters</p>
        ) : (
          <>
            <p className="mb-2 text-text-secondary" data-testid="ltv-scope">
              {ltv.loanId ? `Loan ${ltv.loanId} (${ltv.asset})` : `Portfolio aggregate (${ltv.asset === 'ALL' ? 'all assets' : ltv.asset})`},{' '}
              {ltv.startDate} to {ltv.endDate}, {ltv.series.length} daily points
            </p>
            <div style={{ width: '100%', height: 320 }}>
              <ResponsiveContainer>
                <LineChart data={chartData} margin={{ top: 10, right: 90, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#3a3f4a" strokeDasharray="3 3" />
                  <XAxis dataKey="date" stroke="#a8b2bc" minTickGap={40} />
                  <YAxis stroke="#a8b2bc" domain={[0, Math.ceil((highest + 0.05) * 20) / 20]} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} />
                  <Tooltip formatter={(v) => formatPct(Number(v))} />
                  {filters.regimeOverlay &&
                    ltv.regimePeriods.map((p) => {
                      const fill = REGIME_FILL[p.regime] ?? REGIME_FILL.normal;
                      return (
                        <ReferenceArea key={p.startDate} x1={p.startDate} x2={p.endDate ?? ltv.endDate} fill={fill.colour} fillOpacity={fill.opacity} />
                      );
                    })}
                  {LEVEL_LINES.map((level) => (
                    <ReferenceLine
                      key={level.key}
                      y={ltv.marginLevels[level.key]}
                      stroke={level.colour}
                      strokeWidth={level.width}
                      strokeDasharray="6 4"
                      label={{ value: level.label, position: 'right', fill: level.colour, fontSize: 11 }}
                    />
                  ))}
                  {ltv.marginEvents.map((e) => (
                    <ReferenceLine
                      key={`${e.loanId}-${e.date}-${e.outcome}`}
                      x={e.date}
                      stroke={e.outcome === 'DEFAULT' ? '#e8ecf0' : OUTCOME_STYLE[e.outcome].colour}
                      strokeDasharray={OUTCOME_STYLE[e.outcome].hollow ? '2 3' : undefined}
                    />
                  ))}
                  <Line type="monotone" dataKey="ltv" stroke="#e8ecf0" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <ul className="flex flex-wrap gap-4 mt-2" data-testid="margin-levels">
              {LEVEL_LINES.map((level) => (
                <li key={level.key} style={{ color: level.colour }}>
                  {level.label}: {formatPct(ltv.marginLevels[level.key])}
                </li>
              ))}
              {ltv.marginEvents.length > 0 && (
                <li className="text-text-secondary" data-testid="margin-event-count">
                  {ltv.marginEvents.length} margin call {ltv.marginEvents.length === 1 ? 'marker' : 'markers'}
                </li>
              )}
              {filters.regimeOverlay && ltv.regimePeriods.length === 0 && <li className="text-text-muted">Regime history unavailable</li>}
              {filters.regimeOverlay &&
                ltv.regimePeriods.map((p) => (
                  <li key={p.startDate} className="text-text-secondary">
                    Regime {regimeLabel(p.regime)} from {p.startDate}
                    {p.endDate ? ` to ${p.endDate}` : ''}
                  </li>
                ))}
            </ul>
          </>
        )}
      </Panel>

      <div className="grid md:grid-cols-2 gap-4">
        <Panel title="Drawdown analysis">
          {noData || drawdowns === null || sortedDrawdowns.length === 0 ? (
            <p>No data matches the selected filters</p>
          ) : (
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
                {sortedDrawdowns.map((d) => {
                  const band = drawdownBand(d.maxDrawdownPct);
                  const aboveModel = d.predictedMaxDrawdownPct !== null && d.maxDrawdownPct > d.predictedMaxDrawdownPct;
                  return (
                    <tr key={d.loanId} data-testid="drawdown-row" className="border-b border-border/50">
                      <td className="py-2 pr-3">
                        <button type="button" onClick={() => setFilters((f) => ({ ...f, loanId: d.loanId }))} className="underline">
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
          )}
        </Panel>

        <Panel title="Drawdown frequency">
          {drawdowns === null || noData ? (
            <p>No data matches the selected filters</p>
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
        </Panel>
      </div>

      <MarginCallPanels
        client={client}
        scope={{ startDate: filters.startDate, endDate: filters.endDate, asset: filters.asset, loanId: filters.loanId }}
        reload={reload}
      />

      <Panel title="Model validation" muted>
        <p>Model validation data unavailable. It is outside the MVP.</p>
      </Panel>

      <footer className="text-xs text-text-muted border-t border-border pt-3">{HISTORY_NOTE}</footer>
    </div>
  );
}
