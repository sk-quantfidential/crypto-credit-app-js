'use client';

/**
 * Screen A, Portfolio Securedness (TSE app_portfolio_securedness_screen_spec.md v0.4.0; BFF spec v0.4.0;
 * MVP rules app_mvp_bff_endpoints.md v0.2.0 section 7.2). The Risk State and its dimensions come from the BFF, per the
 * Loan Risk State Standard v0.1.0; the screen never derives them.
 *
 * Read-only. Data comes from GetPortfolioSecuredness and GetConcentrationAnalysis, polled every 60 seconds; spot prices
 * tick from the collateral valuation stream, and a price move asks for fresh securedness at most every 30 seconds.
 * Calendar events, export and drill-downs to Screens B and C are outside the MVP slice.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  COLLATERAL_ASSETS,
  REGIME_OVERRIDES,
  RISK_STATES,
  type CollateralAsset,
  type CollateralValuation,
  type ConcentrationAnalysis,
  type DeteriorationEntry,
  type LoanSecurednessRow,
  type PortfolioSecuredness,
  type RegimeOverride,
  type RiskState,
  type SortColumn,
} from '@/application/dtos/screens';
import type { PriceFrame } from '@/application/dtos/marketPrices';
import { BffError, type IBffClient } from '@/application/ports/IBffClient';
import {
  CHANGE_ICON,
  NO_VALUE,
  DIMENSION_STATUS_LABEL,
  RISK_REVIEW_LABEL,
  RISK_STATE_BAND,
  RISK_STATE_LABEL,
  changeDirection,
  dimensionBand,
  dimensionName,
  crvFreshness,
  formatAge,
  formatChange,
  formatPrice,
  formatQuantity,
  formatSecuredness,
  formatUsd,
  isPositive,
  marketDataFreshness,
  regimeLabel,
  securednessBand,
  type Freshness,
} from '@/application/screens/presentation';
import { MarketPricesPanel } from './MarketPricesPanel';
import { useScreenUpdates } from './useScreenUpdates';

export const LIMITATION_NOTE =
  'Securedness values are based on Collateral Recovery Value (CRV) which estimates recoverable value under regime ' +
  'assumptions. Actual recovery may differ due to liquidation cascades, correlated stress, or operational constraints ' +
  'not captured in the model.';

export interface PortfolioSecurednessScreenProps {
  readonly client: IBffClient;
  readonly csrfToken: string;
  /** Opens Screen I for an asset. */
  readonly onOpenChart: (symbol: string) => void;
  /** Auto-poll interval (S3 Refresh Expectations: 60 seconds). */
  readonly pollMs?: number;
  /** A request still open after this is cancelled (SC-PS-21: 15 seconds). */
  readonly timeoutMs?: number;
  /** Price-driven refreshes at most this often (S3: once per 30 seconds). */
  readonly liveRefreshMs?: number;
  readonly now?: () => Date;
}

interface Query {
  readonly regimeOverride: RegimeOverride;
  readonly riskStates: readonly RiskState[];
  readonly assets: readonly CollateralAsset[];
  readonly borrower: string;
  readonly sortBy: SortColumn;
  readonly sortDirection: 'ASC' | 'DESC';
}

const INITIAL_QUERY: Query = {
  regimeOverride: 'AUTO',
  riskStates: [],
  assets: [],
  borrower: '',
  sortBy: 'securedness',
  sortDirection: 'ASC',
};

type Problem =
  | { kind: 'forbidden' }
  | { kind: 'error'; message: string }
  | { kind: 'timeout' }
  | { kind: 'rejected'; message: string };

const FRESHNESS_CLASS: Record<Freshness, string> = {
  fresh: 'text-primary',
  amber: 'text-warning',
  red: 'text-danger',
};

function toggle<T>(values: readonly T[], value: T): T[] {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}

/** SC-PS-03 and S7: the RAG badge names its drivers, says when a refresh or review is due, and is dashed and marked
 * "incomplete" when a dimension is unknown. */
function RiskBadge({ row }: { row: LoanSecurednessRow }) {
  const band = RISK_STATE_BAND[row.riskState];
  const label = RISK_STATE_LABEL[row.riskState] ?? row.riskState;
  const review = RISK_REVIEW_LABEL[row.riskReview] ?? null;
  const drivers = row.riskStateDrivers.map(dimensionName).join(', ');
  return (
    <span className="flex flex-wrap items-center gap-1">
      <span
        data-testid="risk-state"
        data-complete={row.riskStateComplete ? 'true' : 'false'}
        className="px-2 py-0.5 rounded text-xs whitespace-nowrap"
        style={{
          background: band?.background,
          color: band?.text,
          fontWeight: band?.bold ? 700 : 400,
          outline: row.riskStateComplete ? undefined : '2px dashed currentColor',
          outlineOffset: row.riskStateComplete ? undefined : '1px',
        }}
      >
        {label}
        {row.riskStateComplete ? '' : ' (incomplete)'}
      </span>
      {drivers ? (
        <span data-testid="risk-drivers" className="text-xs text-text-secondary">
          {drivers}
        </span>
      ) : null}
      {review ? (
        <span data-testid="risk-review" className="text-xs font-semibold">
          {review}
        </span>
      ) : null}
    </span>
  );
}

/** The row's dimensions with status, reason and any operation status; drivers are highlighted (S2 Risk Dimensions). */
function RiskDimensions({ row }: { row: LoanSecurednessRow }) {
  return (
    <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 py-2" data-testid="risk-dimensions">
      {row.riskDimensions.map((d) => {
        const band = dimensionBand(d.status);
        const driver = row.riskStateDrivers.includes(d.dimension);
        return (
          <li
            key={d.dimension}
            data-testid="risk-dimension"
            data-dimension={d.dimension}
            data-status={d.status}
            className={`rounded p-2 border ${driver ? 'border-2 border-text-primary' : 'border-border'}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{dimensionName(d.dimension)}</span>
              {band ? (
                <span className="px-2 py-0.5 rounded text-xs" style={{ background: band.background, color: band.text, fontWeight: band.bold ? 700 : 400 }}>
                  {DIMENSION_STATUS_LABEL[d.status] ?? d.status}
                </span>
              ) : (
                <span className="text-xs text-text-secondary">{DIMENSION_STATUS_LABEL[d.status] ?? d.status}</span>
              )}
            </div>
            <p className="text-xs text-text-secondary mt-1">{d.reason}</p>
            {d.operationStatus ? <p className="text-xs mt-1">Operation: {d.operationStatus}</p> : null}
            {d.flags.length > 0 ? <p className="text-xs mt-1">{d.flags.join(', ')}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}

function SecurednessCell({ row }: { row: LoanSecurednessRow }) {
  if (row.securedness === null) {
    return (
      <span title="CRV Service is temporarily unavailable">
        {'\u26A0'} {NO_VALUE}
      </span>
    );
  }
  const band = securednessBand(row.securedness);
  const crvAge = crvFreshness(row.crvAgeSeconds);
  return (
    <span className="inline-flex items-center gap-1">
      {crvAge !== 'fresh' && (
        <span title={`CRV data is ${Math.floor(row.crvAgeSeconds / 60)} minutes old`} aria-label="CRV is stale">
          {'\u23F1'}
        </span>
      )}
      <span
        className="px-2 py-0.5 rounded"
        style={band ? { background: band.background, color: band.text, fontWeight: band.bold ? 700 : 400 } : undefined}
      >
        {row.securedness < 1 ? '\u26A0 ' : ''}
        {formatSecuredness(row.securedness)}
      </span>
    </span>
  );
}

function ChangeCell({ change }: { change: number | null }) {
  const direction = changeDirection(change);
  const colour = {
    up: 'text-primary',
    flat: 'text-text-muted',
    down: 'text-danger',
    severe: 'text-danger font-bold',
    unknown: 'text-text-muted',
  }[direction];
  return (
    <span className={colour} data-direction={direction}>
      {CHANGE_ICON[direction]} {direction === 'unknown' ? '' : formatChange(change)}
    </span>
  );
}

const COLUMNS: readonly { key: SortColumn | null; label: string }[] = [
  { key: 'borrower', label: 'Borrower' },
  { key: 'loan_id', label: 'Loan ID' },
  { key: 'loan_balance', label: 'Loan Balance' },
  { key: 'collateral_asset', label: 'Collateral' },
  { key: null, label: 'Quantity' },
  { key: null, label: 'Spot Price' },
  { key: 'securedness', label: 'Securedness' },
  { key: 'unsecured_amount', label: 'Unsecured' },
  { key: 'maintenance_margin_distance_pct', label: 'Margin Distance' },
  { key: null, label: 'Liquidation Horizon' },
  { key: null, label: 'Risk State' },
  { key: 'securedness_change_24h', label: '24h Change' },
  { key: null, label: 'Driver' },
  { key: null, label: 'Regime' },
];

const DRIVERS: readonly { key: keyof DeteriorationEntry; label: string; colour: string }[] = [
  { key: 'priceAttribution', label: 'Price', colour: '#3498db' },
  { key: 'liquidityAttribution', label: 'Liquidity', colour: '#e67e22' },
  { key: 'regimeAttribution', label: 'Regime', colour: '#9b59b6' },
  { key: 'borrowerAttribution', label: 'Borrower', colour: '#e74c3c' },
  { key: 'operationalAttribution', label: 'Operational', colour: '#7f8c8d' },
];

function Guidance({ children }: { children: React.ReactNode }) {
  return (
    <details className="mt-2 text-xs text-text-secondary">
      <summary className="cursor-pointer">How to read this</summary>
      <p className="mt-1">{children}</p>
    </details>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="bg-background-secondary border border-border rounded p-4">
      <h2 className="text-sm uppercase tracking-wide text-text-secondary mb-3">{title}</h2>
      {children}
    </section>
  );
}

export function PortfolioSecurednessScreen({
  client,
  csrfToken,
  onOpenChart,
  pollMs = 60_000,
  timeoutMs = 15_000,
  liveRefreshMs = 30_000,
  now = () => new Date(),
}: PortfolioSecurednessScreenProps) {
  const [query, setQuery] = useState<Query>(INITIAL_QUERY);
  const [borrowerInput, setBorrowerInput] = useState('');
  const [data, setData] = useState<PortfolioSecuredness | null>(null);
  const [concentration, setConcentration] = useState<ConcentrationAnalysis | null>(null);
  const [concentrationError, setConcentrationError] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastSuccess, setLastSuccess] = useState<Date | null>(null);
  const [live, setLive] = useState<Record<string, CollateralValuation>>({});
  const [reload, setReload] = useState(0);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const lastLiveRefresh = useRef(0);
  const nowRef = useRef(now);
  const acceptedOverride = useRef<RegimeOverride>('AUTO');

  useEffect(() => {
    nowRef.current = now;
  }, [now]);

  const load = useCallback(
    async (current: Query, signal: AbortSignal) => {
      if (signal.aborted) return;
      setLoading(true);
      try {
        const [securedness, conc] = await Promise.all([
          client.getPortfolioSecuredness(
            {
              regimeOverride: current.regimeOverride,
              riskStates: current.riskStates,
              assets: current.assets,
              borrower: current.borrower || undefined,
              sortBy: current.sortBy,
              sortDirection: current.sortDirection,
            },
            signal,
          ),
          client.getConcentration(signal).catch(() => null),
        ]);
        if (signal.aborted) return;
        // SC-PS-11: the new response replaces the old one in one step.
        setData(securedness);
        setConcentration(conc);
        setConcentrationError(conc === null);
        setProblem(null);
        setLastSuccess(nowRef.current());
        acceptedOverride.current = current.regimeOverride;
      } catch (error) {
        if (signal.aborted && (signal.reason as { name?: string } | undefined)?.name === 'TimeoutError') {
          setProblem({ kind: 'timeout' });
        } else if (signal.aborted) {
          return;
        } else if (error instanceof BffError && error.forbidden) {
          setProblem({ kind: 'forbidden' });
        } else if (error instanceof BffError && (error.error === 'INVALID_FILTER' || error.error === 'INVALID_REQUEST')) {
          // SC-PS-13: a rejected value leaves the previous selection in place.
          setProblem({ kind: 'rejected', message: error.message });
          setQuery((q) => ({ ...q, regimeOverride: acceptedOverride.current }));
        } else if (!(error instanceof BffError && error.unauthenticated)) {
          setProblem({ kind: 'error', message: error instanceof Error ? error.message : 'Request failed' });
        }
      } finally {
        if (!signal.aborted || (signal.reason as { name?: string } | undefined)?.name === 'TimeoutError') {
          setLoading(false);
        }
      }
    },
    [client],
  );

  // Fetch on every query change, on manual refresh and on the poll timer.
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), timeoutMs);
    // Started from a callback, so the loading flag is not set synchronously in the effect body.
    void Promise.resolve()
      .then(() => load(query, controller.signal))
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [load, query, reload, timeoutMs]);

  useEffect(() => {
    const interval = setInterval(() => setReload((n) => n + 1), pollMs);
    return () => clearInterval(interval);
  }, [pollMs]);

  // One stream for the page (E3): spot prices per loan, and the panel's prices once the panel knows its assets.
  const [priceAssets, setPriceAssets] = useState<readonly string[] | null>(null);
  const [livePrices, setLivePrices] = useState<Record<string, PriceFrame>>({});
  const updates = useScreenUpdates(client, priceAssets === null ? null : { valuations: true, priceAssets }, {
    onValuation: (frame) => {
      setLive((current) => ({ ...current, [frame.loanId]: frame }));
      const at = nowRef.current().getTime();
      if (at - lastLiveRefresh.current >= liveRefreshMs) {
        lastLiveRefresh.current = at;
        setReload((n) => n + 1);
      }
    },
    onOpen: () => setLivePrices({}),
    onPrice: (frame) => setLivePrices((current) => ({ ...current, [frame.asset]: frame })),
  });
  useEffect(() => {
    // The screen has just loaded, so the first price move waits a full interval.
    lastLiveRefresh.current = nowRef.current().getTime();
  }, []);

  const sortBy = (column: SortColumn) =>
    setQuery((q) => ({
      ...q,
      sortBy: column,
      sortDirection: q.sortBy === column && q.sortDirection === 'ASC' ? 'DESC' : 'ASC',
    }));

  if (problem?.kind === 'forbidden') {
    return (
      <p role="alert" className="mt-16 text-center font-mono text-text-primary">
        You do not have permission to view the portfolio
      </p>
    );
  }

  if (data === null) {
    if (problem) {
      // SC-PS-19: no previous data to keep.
      return (
        <section role="alert" className="mt-16 text-center font-mono">
          <p className="text-text-primary mb-4">Unable to load portfolio data</p>
          <button type="button" onClick={() => setReload((n) => n + 1)} className="px-4 py-2 rounded bg-primary text-background font-bold">
            Retry
          </button>
        </section>
      );
    }
    return <p className="mt-16 text-center font-mono text-text-secondary">Loading portfolio{'\u2026'}</p>;
  }

  const summary = data.summary;
  const freshness = marketDataFreshness(data.marketDataAgeSeconds);
  const maxDrop = Math.max(0.0001, ...data.deterioration.map((e) => Math.abs(e.securednessChange24h)));

  return (
    <div className="max-w-[1600px] mx-auto p-4 font-mono text-sm text-text-primary space-y-4">
      <header className="flex flex-wrap items-center gap-4">
        <h1 className="text-xl">Portfolio Securedness</h1>
        <span data-testid="regime" className="px-2 py-1 rounded border border-border">
          Regime: {regimeLabel(data.regime)}
          {data.regimeIsOverride ? ' (override)' : ''}
        </span>
        <label className="flex items-center gap-2">
          Regime override
          <select
            aria-label="Regime override"
            value={query.regimeOverride}
            onChange={(e) => setQuery((q) => ({ ...q, regimeOverride: e.target.value as RegimeOverride }))}
            className="bg-background-tertiary border border-border rounded px-2 py-1"
          >
            {REGIME_OVERRIDES.map((r) => (
              <option key={r} value={r}>
                {r === 'AUTO' ? 'Auto' : regimeLabel(r)}
              </option>
            ))}
          </select>
        </label>
        <span data-testid="freshness" data-freshness={freshness} className={FRESHNESS_CLASS[freshness]}>
          Market data {formatAge(data.marketDataAgeSeconds)}
        </span>
        <button type="button" onClick={() => setReload((n) => n + 1)} className="px-3 py-1 rounded border border-border">
          Refresh
        </button>
        {loading && (
          <span role="status" aria-label="Refreshing" className="animate-spin">
            {'\u25CC'}
          </span>
        )}
      </header>

      {problem?.kind === 'error' && (
        <div role="alert" className="bg-danger text-white rounded px-3 py-2">
          Connection Error. Showing data from {lastSuccess?.toISOString() ?? data.timestamp}.
        </div>
      )}
      {problem?.kind === 'timeout' && (
        <div role="alert" className="bg-warning text-black rounded px-3 py-2">
          Request Timeout. Showing data from {lastSuccess?.toISOString() ?? data.timestamp}.
        </div>
      )}
      {problem?.kind === 'rejected' && (
        <div role="alert" className="bg-warning text-black rounded px-3 py-2">
          {problem.message}
        </div>
      )}

      <Panel title="Portfolio summary">
        <dl className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
          <div>
            <dt className="text-text-secondary">Total Loan Notional</dt>
            <dd data-testid="total-notional">{formatUsd(summary.totalLoanNotional)}</dd>
          </div>
          <div>
            <dt className="text-text-secondary">Aggregate CRV</dt>
            <dd data-testid="aggregate-crv">
              {summary.aggregateCrv === null ? 'CRV data unavailable' : formatUsd(summary.aggregateCrv)}
            </dd>
          </div>
          <div>
            <dt className="text-text-secondary">Securedness Ratio</dt>
            <dd data-testid="securedness-ratio" title={summary.portfolioSecurednessRatio === null ? 'CRV Service is temporarily unavailable' : undefined}>
              {summary.portfolioSecurednessRatio === null ? 'CRV data unavailable' : formatSecuredness(summary.portfolioSecurednessRatio)}
            </dd>
          </div>
          <div>
            <dt className="text-text-secondary">Unsecured Exposure</dt>
            <dd data-testid="unsecured" className={isPositive(summary.totalUnsecuredExposure) ? 'text-danger' : ''}>
              {formatUsd(summary.totalUnsecuredExposure)}
            </dd>
          </div>
          <div>
            <dt className="text-text-secondary">24h Notional Change</dt>
            <dd>{formatUsd(summary.notionalChange24h)}</dd>
          </div>
          <div>
            <dt className="text-text-secondary">24h CRV Change</dt>
            <dd>{formatUsd(summary.crvChange24h)}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-text-secondary">Loans by risk state ({summary.loanCount})</dt>
            <dd className="flex flex-wrap gap-2 mt-1" data-testid="risk-counts">
              {RISK_STATES.map((state) => (
                <span key={state} className="whitespace-nowrap">
                  {RISK_STATE_LABEL[state]}: {summary.loansByRiskState[state] ?? 0}
                </span>
              ))}
              {summary.incompleteRiskStateCount > 0 ? (
                <span className="whitespace-nowrap text-warning" data-testid="incomplete-count">
                  Incomplete: {summary.incompleteRiskStateCount}
                </span>
              ) : null}
            </dd>
          </div>
        </dl>
        <Guidance>
          The Portfolio Securedness Ratio shows what fraction of total lending is covered by recoverable collateral
          value. A ratio of 1.00 means the portfolio is exactly covered; above 1.00 means the collateral buffer is
          positive. Total Unsecured Exposure is the aggregate amount that would be lost if all under-secured loans
          defaulted simultaneously and CRV estimates proved accurate.
        </Guidance>
      </Panel>

      <MarketPricesPanel
        client={client}
        csrfToken={csrfToken}
        livePrices={livePrices}
        updates={updates}
        onAssets={setPriceAssets}
        onOpenChart={onOpenChart}
        now={now}
      />

      <Panel title="Loans">
        <div className="flex flex-wrap gap-4 mb-3" role="group" aria-label="Filters">
          <fieldset className="flex gap-2 items-center">
            <legend className="sr-only">Risk state</legend>
            {RISK_STATES.map((state) => (
              <label key={state} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={query.riskStates.includes(state)}
                  onChange={() => setQuery((q) => ({ ...q, riskStates: toggle(q.riskStates, state) }))}
                />
                {RISK_STATE_LABEL[state]}
              </label>
            ))}
          </fieldset>
          <fieldset className="flex gap-2 items-center">
            <legend className="sr-only">Collateral asset</legend>
            {COLLATERAL_ASSETS.map((asset) => (
              <label key={asset} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={query.assets.includes(asset)}
                  onChange={() => setQuery((q) => ({ ...q, assets: toggle(q.assets, asset) }))}
                />
                {asset}
              </label>
            ))}
          </fieldset>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setQuery((q) => ({ ...q, borrower: borrowerInput.trim() }));
            }}
          >
            <input
              aria-label="Borrower search"
              placeholder="Borrower"
              value={borrowerInput}
              onChange={(e) => setBorrowerInput(e.target.value)}
              className="bg-background-tertiary border border-border rounded px-2 py-1"
            />
          </form>
        </div>
        {data.loans.length === 0 ? (
          <p>No active loans</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-text-secondary border-b border-border">
                  {COLUMNS.map((c) => (
                    <th key={c.label} className="py-2 pr-3 font-normal" aria-sort={c.key && query.sortBy === c.key ? (query.sortDirection === 'ASC' ? 'ascending' : 'descending') : undefined}>
                      {c.key ? (
                        <button type="button" onClick={() => sortBy(c.key as SortColumn)} className="hover:text-text-primary">
                          {c.label}
                          {query.sortBy === c.key ? (query.sortDirection === 'ASC' ? ' \u25B4' : ' \u25BE') : ''}
                        </button>
                      ) : (
                        c.label
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.loans.map((row) => {
                  const tick = live[row.loanId];
                  const open = openRow === row.loanId;
                  return (
                    <React.Fragment key={row.loanId}>
                    <tr data-testid="loan-row" className="border-b border-border/50">
                      <td className="py-2 pr-3">{row.borrower}</td>
                      <td className="pr-3">{row.loanId}</td>
                      <td className="pr-3">{formatUsd(row.loanBalance)}</td>
                      <td className="pr-3">{row.collateralAsset}</td>
                      <td className="pr-3">{formatQuantity(row.collateralQuantity)}</td>
                      <td className="pr-3" data-testid="spot-price" data-live={tick ? 'true' : 'false'}>
                        {formatPrice(tick ? tick.price : row.spotPrice)}
                        {tick?.stale ? ' (stale)' : ''}
                      </td>
                      <td className="pr-3">
                        <SecurednessCell row={row} />
                      </td>
                      <td className={`pr-3 ${isPositive(row.unsecuredAmount) ? 'text-danger' : ''}`}>{formatUsd(row.unsecuredAmount)}</td>
                      <td className="pr-3">{row.maintenanceMarginDistancePct.toFixed(1)}%</td>
                      <td className="pr-3">{row.liquidationHorizonHours === null ? NO_VALUE : `${row.liquidationHorizonHours.toFixed(1)}h`}</td>
                      <td className="pr-3">
                        <button
                          type="button"
                          aria-expanded={open}
                          aria-label={`Risk dimensions for ${row.loanId}`}
                          onClick={() => setOpenRow(open ? null : row.loanId)}
                          className="text-left"
                        >
                          <RiskBadge row={row} />
                        </button>
                      </td>
                      <td className="pr-3">
                        <ChangeCell change={row.securednessChange24h} />
                      </td>
                      <td className="pr-3">{row.changeDriver}</td>
                      <td className="pr-3">{regimeLabel(row.regime)}</td>
                    </tr>
                    {open ? (
                      <tr className="border-b border-border/50">
                        <td colSpan={COLUMNS.length}>
                          <RiskDimensions row={row} />
                        </td>
                      </tr>
                    ) : null}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Guidance>
          Each row represents one loan facility. Securedness is CRV divided by loan balance: it measures what fraction
          of the loan is recoverable through collateral liquidation, not the mark-to-market collateral value. A
          securedness of 0.90 means 10% of the loan would be unrecoverable. The 24h Change column shows whether
          securedness is improving or deteriorating. Focus on deterioration trends, not absolute levels.
        </Guidance>
      </Panel>

      <div className="grid md:grid-cols-3 gap-4">
        <Panel title="Deterioration (24h)">
          {data.deterioration.length === 0 ? (
            <p className="text-text-secondary">No loan deteriorated in the last 24 hours</p>
          ) : (
            <ol className="space-y-2" data-testid="waterfall">
              {data.deterioration.map((entry) => (
                <li key={entry.loanId}>
                  <div className="flex justify-between">
                    <span>
                      {entry.loanId} {entry.borrower}
                    </span>
                    <span className="text-danger">{formatChange(entry.securednessChange24h)}</span>
                  </div>
                  <div className="flex h-3 bg-background-tertiary rounded overflow-hidden" aria-hidden="true">
                    {DRIVERS.map((d) => {
                      const part = Math.abs(entry[d.key] as number);
                      return part > 0 ? (
                        <span key={d.key} title={`${d.label} ${formatChange(entry[d.key] as number)}`} style={{ width: `${(part / maxDrop) * 100}%`, background: d.colour }} />
                      ) : null;
                    })}
                  </div>
                </li>
              ))}
            </ol>
          )}
          <Guidance>
            This ranks loans by how much their securedness worsened over the past 24 hours. The coloured segments show
            why: blue for price decline, orange for liquidity drying up, purple for regime shifts, red for borrower
            actions.
          </Guidance>
        </Panel>

        <Panel title="Concentration by asset">
          {concentrationError || concentration === null ? (
            <p className="text-text-secondary">Concentration data unavailable</p>
          ) : concentration.entries.length === 0 ? (
            <p className="text-text-secondary">No exposure</p>
          ) : (
            <ul className="space-y-2" data-testid="concentration">
              {concentration.entries.map((entry) => (
                <li
                  key={entry.name}
                  data-breach={entry.breach ? 'true' : 'false'}
                  className={`rounded p-2 ${entry.breach ? 'border-2 border-danger' : 'border border-border'}`}
                  style={{ background: `rgba(0, 184, 92, ${Math.min(0.15 + entry.exposurePct / 100, 0.9)})` }}
                >
                  {entry.breach ? '! ' : ''}
                  {entry.name}: {formatUsd(entry.exposureAmount)} ({entry.exposurePct.toFixed(1)}%), {entry.loanCount}{' '}
                  {entry.loanCount === 1 ? 'loan' : 'loans'}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-text-secondary">
            {concentration?.policyLimitPct === null || concentration === null
              ? 'No concentration limit set'
              : `Policy limit ${concentration.policyLimitPct}%`}
          </p>
        </Panel>

        <Panel title="Calendar events">
          <p className="text-text-secondary">Calendar data unavailable</p>
          <p className="mt-2 text-xs text-text-muted">The events feed arrives with the Market Intelligence Gateway.</p>
        </Panel>
      </div>

      <footer className="text-xs text-text-muted border-t border-border pt-3">{LIMITATION_NOTE}</footer>
    </div>
  );
}
