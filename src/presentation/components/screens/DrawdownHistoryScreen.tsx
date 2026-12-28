'use client';

/**
 * Screen F, Drawdown & LTV History (TSE app_drawdown_ltv_history_screen_spec.md v0.6.0; BFF spec v0.8.0; MVP rules
 * app_mvp_bff_endpoints.md v0.3.4 sections 4, 7.3 and 7.4).
 *
 * Read-only and historic: it loads on request, and by itself only while prices are still loading (SC-DH-01j). What is
 * shown always carries the filters it was loaded with, so a failed load never puts old data under new filters. Model
 * validation is outside the MVP slice.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  COLLATERAL_ASSETS,
  type CollateralAsset,
  type DrawdownAnalysis,
  type LtvTimeSeries,
  type MarginCallHistory,
  type MarginDistanceLine,
  type MarginDistanceSeries,
} from '@/application/dtos/screens';
import { BffError, type IBffClient } from '@/application/ports/IBffClient';
import { chartDomain, knownAtFor } from '@/application/screens/loanHistory';
import { dataAsOf, defaultRange, isoDate, validateRange } from '@/application/screens/presentation';
import { DAY, formatDay } from '@/application/screens/timeChart';
import { HistoryPanel } from './HistoryPanel';
import { LoanHistoryView } from './LoanHistoryView';
import { PortfolioHistoryView } from './PortfolioHistoryView';

export const HISTORY_NOTE =
  'LTV is calculated from hourly closing prices. Moves inside an hour appear only as margin calls.';

/** How long to wait before asking again while prices load (SC-DH-01j). */
export const ASK_AGAIN_MS = 10_000;

const QUICK_RANGES = [
  { label: '30 days', days: 30 },
  { label: '60 days', days: 60 },
] as const;

const systemClock = () => new Date();

export interface DrawdownHistoryScreenProps {
  readonly client: IBffClient;
  readonly now?: () => Date;
}

interface Filters {
  readonly startDate: string;
  readonly endDate: string;
  readonly asset: CollateralAsset | null;
  readonly loanId: string | null;
  /** The "As known on" day, or null for the records as they are now. */
  readonly knownOn: string | null;
}

/** The drawdown figures are a second request: when it fails, the distances still show (SC-DH-18). */
interface Drawdowns {
  readonly analysis: DrawdownAnalysis | null;
  readonly problem: 'none' | 'waiting' | 'failed';
}

interface Loaded {
  readonly filters: Filters;
  readonly at: Date;
  readonly calls: MarginCallHistory | null;
  readonly view:
    | { readonly kind: 'portfolio'; readonly distance: MarginDistanceSeries; readonly drawdowns: Drawdowns }
    | { readonly kind: 'loan'; readonly series: LtvTimeSeries };
}

type Problem = 'forbidden' | 'error' | 'no-data' | 'waiting';

function problemOf(error: unknown): Problem | null {
  if (!(error instanceof BffError)) return 'error';
  if (error.forbidden) return 'forbidden';
  if (error.unauthenticated) return null;
  if (error.error === 'NO_DATA_FOR_PERIOD') return 'no-data';
  return error.error === 'DEPENDENCY_UNAVAILABLE' ? 'waiting' : 'error';
}

async function readDrawdowns(request: Promise<DrawdownAnalysis>): Promise<Drawdowns> {
  try {
    return { analysis: await request, problem: 'none' };
  } catch (error) {
    const problem = problemOf(error);
    if (problem === null || problem === 'forbidden') throw error;
    if (problem === 'no-data') return { analysis: null, problem: 'none' };
    return { analysis: null, problem: problem === 'waiting' ? 'waiting' : 'failed' };
  }
}

/** Margin calls come from another service: the screen shows the rest without them (SC-DH-01m). */
async function orUnreadable<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof BffError && (error.unauthenticated || error.forbidden)) throw error;
    return null;
  }
}

async function loadHistory(client: IBffClient, filters: Filters, at: Date, signal: AbortSignal): Promise<Loaded> {
  const range = {
    startDate: filters.startDate,
    endDate: filters.endDate,
    knownAt: knownAtFor(filters.knownOn, at),
  };
  const asset = filters.asset ?? undefined;
  const loanId = filters.loanId ?? undefined;
  if (loanId !== undefined) {
    // Without the asset: a loan id names one loan, whatever the Asset filter says.
    const calls = orUnreadable(client.getMarginCallHistory({ ...range, loanId }, signal));
    const [series, history] = await Promise.all([client.getLtvTimeSeries({ ...range, loanId }, signal), calls]);
    return { filters, at, calls: history, view: { kind: 'loan', series } };
  }
  const [distance, drawdowns, history] = await Promise.all([
    client.getMarginDistanceSeries({ ...range, asset }, signal),
    readDrawdowns(client.getDrawdownAnalysis({ ...range, asset }, signal)),
    orUnreadable(client.getMarginCallHistory({ ...range, asset }, signal)),
  ]);
  return { filters, at, calls: history, view: { kind: 'portfolio', distance, drawdowns } };
}

function pricesLoading(loaded: Loaded): boolean {
  const { view } = loaded;
  return view.kind === 'loan'
    ? view.series.historyStatus === 'LOADING'
    : view.distance.historyStatus === 'LOADING' ||
        view.drawdowns.analysis?.historyStatus === 'LOADING' ||
        view.drawdowns.problem === 'waiting';
}

/** The time of the latest price in what is shown. */
function lastPriceTime(loaded: Loaded): string | null {
  const { view } = loaded;
  if (view.kind === 'loan') return view.series.lastSnapshotTimestamp;
  return view.distance.lines.reduce<string | null>((latest, line) => {
    const time = line.points.at(-1)?.time ?? null;
    return time !== null && (latest === null || Date.parse(time) > Date.parse(latest)) ? time : latest;
  }, null);
}

const FIELD = 'bg-background-tertiary border border-border rounded px-2 py-1';
const BUTTON = 'px-3 py-1 rounded border border-border';

export function DrawdownHistoryScreen({ client, now = systemClock }: DrawdownHistoryScreenProps) {
  const [filters, setFilters] = useState<Filters>(() => ({
    ...defaultRange(now()),
    asset: null,
    loanId: null,
    knownOn: null,
  }));
  const [startInput, setStartInput] = useState(filters.startDate);
  const [endInput, setEndInput] = useState(filters.endDate);
  const [knownInput, setKnownInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  /** The loans of the last portfolio view, for the Loan filter and the borrower's name. */
  const [loans, setLoans] = useState<readonly MarginDistanceLine[]>([]);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [settled, setSettled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  const load = useCallback(
    async (current: Filters, signal: AbortSignal): Promise<'again' | 'failed' | 'done'> => {
      setBusy(true);
      try {
        const next = await loadHistory(client, current, now(), signal);
        if (signal.aborted) return 'done';
        setLoaded(next);
        setProblem(null);
        if (next.view.kind === 'portfolio') setLoans(next.view.distance.lines);
        setSettled(true);
        setBusy(false);
        return pricesLoading(next) ? 'again' : 'done';
      } catch (error) {
        if (signal.aborted) return 'done';
        const found = problemOf(error);
        // SC-DH-17: what was shown stays shown, unless the answer is that there is nothing to show.
        if (found === 'no-data') {
          setLoaded(null);
          if (current.loanId === null) setLoans([]);
        }
        setProblem(found);
        setSettled(true);
        setBusy(false);
        if (found === 'waiting') return 'again';
        return found === 'error' ? 'failed' : 'done';
      }
    },
    [client, now],
  );

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let waiting = false;
    const ask = async () => {
      const answer = await load(filters, controller.signal);
      // One failed request does not end the wait for prices that were still loading.
      waiting = answer === 'again' || (waiting && answer === 'failed');
      if (waiting && !controller.signal.aborted) timer = setTimeout(() => void ask(), ASK_AGAIN_MS);
    };
    void Promise.resolve().then(ask);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [load, filters, reload]);

  const openLoan = useCallback((loanId: string | null) => setFilters((f) => ({ ...f, loanId })), []);

  const applyRange = (startDate: string, endDate: string) => {
    const error = validateRange(startDate, endDate, now());
    setInputError(error);
    if (error === null) setFilters((f) => ({ ...f, startDate, endDate }));
  };
  const quickRange = (range: { startDate: string; endDate: string }) => {
    setStartInput(range.startDate);
    setEndInput(range.endDate);
    applyRange(range.startDate, range.endDate);
  };
  const changeKnownOn = (day: string) => {
    setKnownInput(day);
    if (day === '') {
      setInputError(null);
      setFilters((f) => ({ ...f, knownOn: null }));
      return;
    }
    // While a year is being typed the field reports years such as 0020.
    if (!/^[1-9]\d{3}-/.test(day)) return;
    if (day > isoDate(now())) {
      setInputError('The As known on date cannot be in the future');
      return;
    }
    setInputError(null);
    setFilters((f) => ({ ...f, knownOn: day }));
  };

  if (problem === 'forbidden') {
    return (
      <p role="alert" className="mt-16 text-center font-mono text-text-primary">
        Insufficient permissions to view loan performance data
      </p>
    );
  }
  if (!settled) {
    return <p className="mt-16 text-center font-mono text-text-secondary">Loading history{'\u2026'}</p>;
  }

  const asOf = loaded === null ? null : dataAsOf(lastPriceTime(loaded), loaded.at);
  const domain = loaded === null ? null : chartDomain(loaded.filters.startDate, loaded.filters.endDate, loaded.at);
  const shownFor = loaded?.filters ?? filters;
  const knownOn = knownAtFor(shownFor.knownOn, loaded?.at ?? now()) === undefined ? null : shownFor.knownOn;
  const past = loaded !== null && (knownOn !== null || loaded.filters.endDate < isoDate(loaded.at));
  const loanOptions = filters.loanId !== null && !loans.some((l) => l.loanId === filters.loanId) ? [filters.loanId] : [];

  return (
    <div className="max-w-[1600px] mx-auto p-4 font-mono text-sm text-text-primary space-y-4" aria-busy={busy}>
      <header className="flex flex-wrap items-center gap-4">
        <h1 className="text-xl">Drawdown &amp; LTV History</h1>
        {asOf !== null && (
          <span data-testid="as-of" data-freshness={asOf.freshness} className={asOf.freshness === 'fresh' ? 'text-primary' : 'text-warning'}>
            {asOf.text}
          </span>
        )}
        <button type="button" onClick={() => setReload((n) => n + 1)} className={BUTTON}>
          Refresh
        </button>
        {busy && <span className="text-text-secondary">Loading{'\u2026'}</span>}
        <label className="flex items-center gap-2 ml-auto">
          As known on
          <input type="date" aria-label="As known on" value={knownInput} onChange={(e) => changeKnownOn(e.target.value)} className={FIELD} />
        </label>
      </header>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          applyRange(startInput, endInput);
        }}
        className="flex flex-wrap items-end gap-3"
        aria-label="Filters"
      >
        <label className="flex flex-col">
          Loan
          <select aria-label="Loan" value={filters.loanId ?? 'ALL'} onChange={(e) => openLoan(e.target.value === 'ALL' ? null : e.target.value)} className={FIELD}>
            <option value="ALL">All loans (portfolio)</option>
            {loanOptions.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
            {[...loans]
              .sort((a, b) => a.loanId.localeCompare(b.loanId))
              .map((l) => (
                <option key={l.loanId} value={l.loanId}>
                  {l.loanId} {l.asset}
                </option>
              ))}
          </select>
        </label>
        <label className="flex flex-col">
          Asset
          <select
            aria-label="Asset"
            value={filters.asset ?? 'ALL'}
            onChange={(e) => {
              // The Loan list belongs to the last portfolio shown: empty until the new one arrives.
              setLoans([]);
              setFilters((f) => ({ ...f, loanId: null, asset: e.target.value === 'ALL' ? null : (e.target.value as CollateralAsset) }));
            }}
            className={FIELD}
          >
            <option value="ALL">All assets</option>
            {COLLATERAL_ASSETS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col">
          Start date
          <input type="date" aria-label="Start date" value={startInput} onChange={(e) => setStartInput(e.target.value)} className={FIELD} />
        </label>
        <label className="flex flex-col">
          End date
          <input type="date" aria-label="End date" value={endInput} onChange={(e) => setEndInput(e.target.value)} className={FIELD} />
        </label>
        <button type="submit" className="px-3 py-1 rounded bg-primary text-background font-bold">
          Apply
        </button>
        {QUICK_RANGES.map(({ label, days }) => (
          <button
            key={label}
            type="button"
            className={BUTTON}
            onClick={() => quickRange({ startDate: isoDate(new Date(now().getTime() - (days - 1) * DAY)), endDate: isoDate(now()) })}
          >
            {label}
          </button>
        ))}
        <button type="button" className={BUTTON} onClick={() => quickRange(defaultRange(now()))}>
          1 year
        </button>
        {inputError && (
          <p role="alert" className="text-danger-light">
            {inputError}
          </p>
        )}
      </form>

      {problem === 'error' && (
        <div role="alert" className="bg-danger text-white rounded px-3 py-2 flex items-center gap-3">
          Data Load Error
          <button type="button" onClick={() => setReload((n) => n + 1)} className="px-2 py-0.5 rounded border border-white">
            Retry
          </button>
        </div>
      )}
      {problem === 'waiting' && (
        <p role="status" className="border border-warning rounded px-3 py-2 text-warning">
          Prices are not available yet. Trying again
        </p>
      )}
      {problem === null && loaded !== null && pricesLoading(loaded) && (
        <p role="status" className="border border-info rounded px-3 py-2 text-info">
          Loading price history
        </p>
      )}
      {knownOn !== null && (
        <p role="status" className="border border-warning rounded px-3 py-2 text-warning flex items-center gap-3">
          Showing the records as known on {formatDay(knownOn)}
          <button type="button" onClick={() => changeKnownOn('')} className={BUTTON}>
            Show latest
          </button>
        </p>
      )}

      {problem === 'no-data' &&
        ['LTV and collateral price', 'Loans', 'Margin calls in this period'].map((title) => (
          <HistoryPanel key={title} title={title}>
            <p>No data matches the selected filters</p>
          </HistoryPanel>
        ))}
      {loaded !== null && domain !== null && loaded.view.kind === 'portfolio' && (
        <PortfolioHistoryView
          distance={loaded.view.distance}
          drawdowns={loaded.view.drawdowns.analysis}
          drawdownsFailed={loaded.view.drawdowns.problem !== 'none'}
          calls={loaded.calls}
          domain={domain}
          past={past}
          onOpen={openLoan}
        />
      )}
      {loaded !== null && domain !== null && loaded.view.kind === 'loan' && (
        <LoanHistoryView
          key={loaded.view.series.loanId}
          series={loaded.view.series}
          borrower={loans.find((l) => l.loanId === loaded.filters.loanId)?.borrower ?? null}
          calls={loaded.calls}
          domain={domain}
          past={past}
          onBack={() => openLoan(null)}
        />
      )}

      <HistoryPanel title="Model validation" muted>
        <p>Model validation data unavailable. It is outside the MVP.</p>
      </HistoryPanel>

      <footer className="text-xs text-text-muted border-t border-border pt-3">{HISTORY_NOTE}</footer>
    </div>
  );
}
