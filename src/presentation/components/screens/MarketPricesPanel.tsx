'use client';

/**
 * Market Prices panel of Screen I, hosted by Screen A (TSE app_asset_prices_screen_spec.md v0.2.0; BFF spec v0.2.0).
 *
 * The user's own asset list with live prices; loan collateral is always on it. Prices and loan figures come from the BFF,
 * and nothing is estimated here or kept in the browser: when they cannot be read, the panel says so and shows none.
 */

import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MAX_CHOSEN_ASSETS,
  type CatalogueAsset,
  type MarketPriceRow,
  type MarketPrices,
  type PanelColumn,
  type PanelList,
  type PriceFrame,
} from '@/application/dtos/marketPrices';
import { BffError } from '@/application/ports/IBffClient';
import type { IMarketPricesClient } from '@/application/ports/IMarketPricesClient';
import {
  COLUMN_LABEL,
  addAsset,
  displayOrder,
  formatAssetPrice,
  formatFull,
  formatPriceAge,
  formatShort,
  formatSignedPct,
  moveAsset,
  nextSort,
  offeredColumns,
  removeAsset,
  sortRows,
  sourceName,
  startingList,
  toggleColumn,
  withLivePrice,
  type PanelSort,
} from '@/application/screens/marketPrices';
import { NO_VALUE, formatUsd } from '@/application/screens/presentation';
import { usePanelList, type ListProblem } from './usePanelList';
import type { ScreenUpdates } from './useScreenUpdates';

export interface MarketPricesPanelProps {
  readonly client: IMarketPricesClient;
  readonly csrfToken: string;
  /** The newest price event per asset, from the page's stream. */
  readonly livePrices: Readonly<Record<string, PriceFrame>>;
  readonly updates: ScreenUpdates;
  /** The assets to stream prices for; empty when there are none to show. */
  readonly onAssets: (symbols: readonly string[]) => void;
  readonly onOpenChart: (symbol: string) => void;
  /** Loan figures are at most 60 seconds old (S4), so they are read again well inside that. */
  readonly pollMs?: number;
  readonly retryMs?: number;
  readonly timeoutMs?: number;
  readonly now?: () => Date;
}

type Read =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly prices: MarketPrices; readonly clockOffsetMs: number }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'forbidden' };

export function chartPath(symbol: string): string {
  return `/market-prices/${encodeURIComponent(symbol)}`;
}

const BUTTON = 'px-3 py-1 rounded border border-border hover:border-border-light disabled:opacity-40';
const TEXT_COLUMNS: readonly PanelColumn[] = ['SOURCE'];

function StaleMark({ children }: { children?: React.ReactNode }) {
  return (
    <span className="text-warning whitespace-nowrap">
      <span className="px-1.5 py-0.5 mr-1 rounded border border-warning text-xs">Stale</span>
      {children}
    </span>
  );
}

function ChangeCell({ row }: { row: MarketPriceRow }) {
  const change = row.change24hPct;
  if (change === null) return <span className="text-text-secondary">{NO_VALUE}</span>;
  const text = formatSignedPct(change);
  const [icon, colour] = change > 0 ? ['\u25B2', 'text-primary'] : change < 0 ? ['\u25BC', 'text-danger-light'] : ['', ''];
  return (
    <span className={`whitespace-nowrap ${row.stale ? 'text-text-secondary' : colour}`}>
      {icon} {text}
      {row.stale ? <span className="block text-xs">at last price (stale)</span> : null}
    </span>
  );
}

function LoansCell({ row }: { row: MarketPriceRow }) {
  if (!row.loanCount) return <span className="text-text-secondary">{NO_VALUE}</span>;
  const others = row.otherPolicyLoanCount ?? 0;
  return (
    <>
      {row.loanCount}
      {others > 0 ? (
        <span className="block text-xs text-warning">
          {others === 1 ? '1 loan uses' : `${others} loans use`} another price source
        </span>
      ) : null}
    </>
  );
}

function FallCell({ row }: { row: MarketPriceRow }) {
  const past = row.pastMaintenanceLoanCount ?? 0;
  if (past === 0 && row.minFallToMarginCallPct === null) return <span className="text-text-secondary">{NO_VALUE}</span>;
  return (
    <>
      {past > 0 ? (
        <span className="px-2 py-0.5 rounded font-bold whitespace-nowrap text-white" style={{ background: '#c0392b' }}>
          {past} past Maintenance
        </span>
      ) : (
        `${row.minFallToMarginCallPct?.toFixed(1)}%`
      )}
      {row.loanFiguresStale ? <StaleMark /> : null}
    </>
  );
}

function Cell({ column, row, ageSeconds }: { column: PanelColumn; row: MarketPriceRow; ageSeconds: number | null }) {
  switch (column) {
    case 'PRICE':
      return (
        <span className={row.stale ? 'text-text-secondary' : ''}>
          {formatAssetPrice(row.price, row.priceDecimals)}
          {row.price !== null && row.divergent ? (
            <span className="block text-xs text-warning">Sources disagree, using {sourceName(row.source)}</span>
          ) : null}
        </span>
      );
    case 'CHANGE_24H':
      return <ChangeCell row={row} />;
    case 'PRICE_AGE':
      if (ageSeconds === null) return <span className="text-text-secondary">No price yet</span>;
      return row.stale ? (
        <StaleMark>{formatPriceAge(ageSeconds)}</StaleMark>
      ) : (
        <span className="text-text-secondary whitespace-nowrap">{formatPriceAge(ageSeconds)}</span>
      );
    case 'LOANS':
      return <LoansCell row={row} />;
    case 'MIN_FALL_TO_MARGIN_CALL':
      return <FallCell row={row} />;
    case 'RANGE_24H':
      return row.low24h === null || row.high24h === null ? (
        NO_VALUE
      ) : (
        <span className="whitespace-nowrap">
          {formatAssetPrice(row.low24h, row.priceDecimals)} {'\u2013'} {formatAssetPrice(row.high24h, row.priceDecimals)}
        </span>
      );
    case 'VOLUME_24H':
      return row.volume24h === null ? (
        NO_VALUE
      ) : (
        <span tabIndex={0} title={`${formatFull(row.volume24h)} ${row.symbol}`} aria-label={`${formatFull(row.volume24h)} ${row.symbol}`}>
          {formatShort(row.volume24h)}
        </span>
      );
    case 'SOURCE':
      return sourceName(row.source);
    case 'LAST_TRADE':
      return row.lastTradePrice === null ? '' : formatAssetPrice(row.lastTradePrice, row.priceDecimals);
    case 'COLLATERAL_VALUE':
      if (row.collateralValue === null || !row.loanCount) return NO_VALUE;
      return (
        <>
          <span tabIndex={0} title={formatUsd(row.collateralValue)} aria-label={formatUsd(row.collateralValue)}>
            ${formatShort(row.collateralValue)}
          </span>
          {row.loanFiguresStale ? <StaleMark /> : null}
        </>
      );
  }
}

function Problem({ problem, onDismiss }: { problem: ListProblem; onDismiss: () => void }) {
  const text = {
    CONFLICT:
      'Your list was changed in another window, so this change was not saved. The current list is shown. Please make the change again.',
    NOT_SAVED: `The change was not saved, so the list is as it was before. ${problem.kind === 'NOT_SAVED' ? problem.message : ''}`,
    UNREADABLE: 'Your list cannot be read right now, so changes cannot be saved. Prices are not affected.',
  }[problem.kind];
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 mb-3 px-3 py-2 rounded bg-warning text-black">
      <span>{text}</span>
      <button type="button" onClick={onDismiss} className="px-3 py-1 rounded border border-black">
        OK
      </button>
    </div>
  );
}

export function MarketPricesPanel({
  client,
  csrfToken,
  livePrices,
  updates,
  onAssets,
  onOpenChart,
  pollMs = 30_000,
  retryMs = 5_000,
  timeoutMs = 15_000,
  now = () => new Date(),
}: MarketPricesPanelProps) {
  const [read, setRead] = useState<Read>({ kind: 'loading' });
  const [reload, setReload] = useState(0);
  const [clockMs, setClockMs] = useState(() => now().getTime());
  const [editing, setEditing] = useState(false);
  const [catalogue, setCatalogue] = useState<readonly CatalogueAsset[] | 'unavailable' | null>(null);
  const [toAdd, setToAdd] = useState('');
  const [sort, setSort] = useState<PanelSort>(null);
  const section = useRef<HTMLElement>(null);
  const focusNext = useRef<readonly string[] | null>(null);
  const callbacks = useRef({ now, onAssets });
  useEffect(() => {
    callbacks.current = { now, onAssets };
  });

  const readAgain = useCallback(() => setReload((n) => n + 1), []);
  const prices = read.kind === 'ready' ? read.prices : null;
  // What a user who has saved nothing starts from: the last list that was read, also when a later read failed.
  const start = useRef<PanelList>({ assets: [], columns: ['PRICE'] });
  const panel = usePanelList(client, csrfToken, () => start.current, readAgain);
  const { seen } = panel;

  // Read now, again on a timer, after a saved change, and when the stream comes back (the catch-up read, S3).
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), timeoutMs);
    let next: ReturnType<typeof setTimeout> | null = null;
    let replaced = false;
    client
      .getMarketPrices(controller.signal)
      .then(
        (result) => {
          if (replaced) return;
          const at = callbacks.current.now().getTime();
          setRead({ kind: 'ready', prices: result, clockOffsetMs: Date.parse(result.timestamp) - at });
          setClockMs(at);
          start.current = startingList(result);
          seen(result.listRevision);
          callbacks.current.onAssets(result.assets.filter((r) => r.available).map((r) => r.symbol));
          next = setTimeout(readAgain, pollMs);
        },
        (error: unknown) => {
          if (replaced) return;
          callbacks.current.onAssets([]);
          if (error instanceof BffError && error.forbidden) {
            setRead({ kind: 'forbidden' });
            return;
          }
          // SC-AP-12: no remembered price either.
          setRead({ kind: 'unavailable' });
          next = setTimeout(readAgain, retryMs);
        },
      )
      .finally(() => clearTimeout(timeout));
    return () => {
      replaced = true;
      clearTimeout(timeout);
      if (next !== null) clearTimeout(next);
      controller.abort();
    };
  }, [client, pollMs, retryMs, timeoutMs, reload, updates.reconnects, readAgain, seen]);

  // A hidden page may have missed updates (S3 Refresh Expectations).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') readAgain();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [readAgain]);

  // Price ages count by themselves, also when nothing arrives.
  useEffect(() => {
    const timer = setInterval(() => setClockMs(callbacks.current.now().getTime()), 1000);
    return () => clearInterval(timer);
  }, []);

  // A row that moves or goes takes the keyboard focus with it, so it is put back on the nearest control.
  useEffect(() => {
    if (focusNext.current === null) return;
    const controls = focusNext.current.map((id) => section.current?.querySelector<HTMLElement>(`[data-control="${CSS.escape(id)}"]`));
    focusNext.current = null;
    controls.find((c) => c && !(c as HTMLButtonElement).disabled)?.focus();
  });

  const loadCatalogue = useCallback(() => {
    setCatalogue(null);
    client.getAssetCatalogue().then(setCatalogue, () => setCatalogue('unavailable'));
  }, [client]);

  const startEditing = () => {
    setEditing(true);
    setSort(null);
    loadCatalogue();
    if (panel.list === null) void panel.load();
  };

  const bySymbol = useMemo(
    () =>
      new Map(
        (prices?.assets ?? []).map((r) => {
          // No price in the last read and no stream: an earlier stream's price would be a remembered one (SC-AP-12).
          const remembered = r.price === null && updates.connection !== 'live';
          return [r.symbol, remembered ? r : withLivePrice(r, livePrices[r.symbol])];
        }),
      ),
    [prices, livePrices, updates.connection],
  );
  const list = panel.ahead ? panel.list : null;
  const symbols = displayOrder(prices?.assets ?? [], list);
  const offered = offeredColumns(prices?.loanDataStatus ?? 'NOT_PERMITTED');
  const columns = (list?.columns ?? prices?.columns ?? []).filter((c) => offered.includes(c));
  const known = symbols.flatMap((s) => bySymbol.get(s) ?? []);
  const rows = sort === null ? symbols.map((s) => bySymbol.get(s) ?? s) : sortRows(known, sort);

  const move = (symbol: string, step: -1 | 1) => {
    focusNext.current = step === -1 ? [`up-${symbol}`, `down-${symbol}`] : [`down-${symbol}`, `up-${symbol}`];
    void panel.change((l) => moveAsset(prices?.assets ?? [], l, symbol, step));
  };
  const remove = (symbol: string) => {
    const at = symbols.indexOf(symbol);
    const others = [...symbols.slice(at + 1), ...symbols.slice(0, at).reverse()];
    focusNext.current = [...others.map((s) => `remove-${s}`), 'edit'];
    void panel.change((l) => removeAsset(l, symbol));
  };
  const addable = Array.isArray(catalogue) ? catalogue.filter((a) => !symbols.includes(a.symbol)) : [];
  const adding = addable.some((a) => a.symbol === toAdd) ? toAdd : (addable[0]?.symbol ?? '');
  const chosen = panel.list?.assets.length ?? 0;

  const header = (extra?: React.ReactNode) => (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3">
      <h2 className="text-sm uppercase tracking-wide text-text-secondary">Market prices</h2>
      <span className="text-xs text-text-secondary">USD, house price policy</span>
      {extra}
    </div>
  );
  const frame = (children: React.ReactNode, busy = false) => (
    <section
      ref={section}
      aria-label="Market prices"
      aria-busy={busy}
      className="bg-background-secondary border border-border rounded p-4"
    >
      {children}
    </section>
  );

  if (read.kind === 'loading') {
    return frame(
      <>
        {header()}
        <p className="sr-only" role="status">
          Loading market prices
        </p>
        {[96, 91, 86, 81].map((width) => (
          <div key={width} className="h-4 my-4 rounded bg-background-tertiary" style={{ width: `${width}%` }} />
        ))}
      </>,
      true,
    );
  }
  if (read.kind === 'forbidden') {
    return frame(
      <>
        {header()}
        <p role="alert">You do not have permission to view market prices</p>
      </>,
    );
  }
  if (read.kind === 'unavailable') {
    return frame(
      <>
        {header()}
        <p role="alert" className="mb-3">
          Prices are unavailable. The rest of this screen still works, but nothing here is estimated or remembered.
        </p>
        <button type="button" onClick={readAgain} className={BUTTON}>
          Retry
        </button>
      </>,
    );
  }

  const serverNow = clockMs + read.clockOffsetMs;
  const age = (row: MarketPriceRow) =>
    row.priceEventTime === null ? null : Math.max(0, (serverNow - Date.parse(row.priceEventTime)) / 1000);
  const seesLoans = read.prices.loanDataStatus !== 'NOT_PERMITTED';

  /** `fixed`: loan collateral that is no longer available and not on the saved list. It cannot be added to it. */
  const rowControls = (symbol: string, removable: boolean, index: number, fixed = false) => (
    <span className="inline-flex items-center justify-end gap-2">
      <button
        type="button"
        data-control={`up-${symbol}`}
        aria-label={`Move ${symbol} up`}
        disabled={fixed || sort !== null || index === 0}
        onClick={() => move(symbol, -1)}
        className={BUTTON}
      >
        {'\u25B2'}
      </button>
      <button
        type="button"
        data-control={`down-${symbol}`}
        aria-label={`Move ${symbol} down`}
        disabled={fixed || sort !== null || index === symbols.length - 1}
        onClick={() => move(symbol, 1)}
        className={BUTTON}
      >
        {'\u25BC'}
      </button>
      {removable ? (
        <button
          type="button"
          data-control={`remove-${symbol}`}
          aria-label={`Remove ${symbol}`}
          onClick={() => remove(symbol)}
          className={BUTTON}
        >
          Remove
        </button>
      ) : (
        <span className="text-xs text-text-secondary">Always listed</span>
      )}
    </span>
  );

  const reason = (row: MarketPriceRow) => {
    if (row.inclusion === 'LOAN_COLLATERAL') {
      return row.collateralStatus === 'MONITOR_ONLY' ? 'Loan collateral, monitor only' : 'Loan collateral';
    }
    return row.collateralStatus === 'MONITOR_ONLY' ? 'Monitor only' : row.inclusion === 'CHOSEN' ? 'Added by you' : null;
  };

  return frame(
    <>
      {header(
        <>
          <span
            role="status"
            className={`text-xs ${updates.connection === 'live' ? 'text-primary' : updates.connection === 'lost' ? 'text-warning' : 'text-text-secondary'}`}
          >
            {{ live: '\u25CF Live', lost: 'Reconnecting, prices are ageing', connecting: 'Connecting' }[updates.connection]}
          </span>
          <span className="ml-auto flex flex-wrap gap-2">
            {sort !== null ? (
              <button type="button" onClick={() => setSort(null)} className={BUTTON}>
                Back to my order
              </button>
            ) : null}
            <button
              type="button"
              data-control="edit"
              aria-expanded={editing}
              onClick={() => (editing ? setEditing(false) : startEditing())}
              className={`${BUTTON} ${editing ? 'border-primary text-primary' : ''}`}
            >
              {editing ? 'Done' : 'Edit list'}
            </button>
          </span>
        </>,
      )}

      {known.some((r) => r.source === 'synthetic') ? (
        <p className="mb-3 px-3 py-2 rounded bg-warning text-black">Synthetic prices. Not from any market.</p>
      ) : null}
      {read.prices.loanDataStatus === 'UNAVAILABLE' ? (
        <p className="mb-3 text-warning">Loan figures are unavailable. Loan collateral may be missing from this list.</p>
      ) : null}
      {panel.problem ? <Problem problem={panel.problem} onDismiss={panel.dismiss} /> : null}

      {editing ? (
        <div className="mb-3 p-4 rounded border border-border bg-background space-y-4" role="group" aria-label="Edit list">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">
              Add asset
              <select
                value={adding}
                onChange={(e) => setToAdd(e.target.value)}
                disabled={addable.length === 0}
                className="bg-background-tertiary border border-border rounded px-2 py-1"
              >
                {addable.length === 0 ? <option value="">{Array.isArray(catalogue) ? 'Every asset is listed' : ''}</option> : null}
                {addable.map((a) => (
                  <option key={a.symbol} value={a.symbol}>
                    {a.symbol} {a.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={adding === '' || panel.list === null || chosen >= MAX_CHOSEN_ASSETS}
              onClick={() => void panel.change((l) => addAsset(l, adding))}
              className={BUTTON}
            >
              Add
            </button>
            {catalogue === 'unavailable' ? (
              <span className="text-warning">
                The assets to choose from are unavailable.{' '}
                <button type="button" onClick={loadCatalogue} className="underline">
                  Retry
                </button>
              </span>
            ) : null}
            {panel.list !== null ? (
              <span className="text-xs text-text-secondary">
                {chosen} of {MAX_CHOSEN_ASSETS} on your saved list
              </span>
            ) : null}
          </div>
          <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
            <legend className="text-text-secondary mb-1">Columns</legend>
            {offered.map((c) => (
              <label key={c} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={columns.includes(c)}
                  disabled={c === 'PRICE' || panel.list === null}
                  onChange={() => void panel.change((l) => toggleColumn(l, c))}
                />
                {COLUMN_LABEL[c]}
              </label>
            ))}
          </fieldset>
        </div>
      ) : null}

      {symbols.length === 0 ? (
        <>
          <p className="mb-3">No assets on your list</p>
          {editing ? null : (
            <button type="button" onClick={startEditing} className="px-4 py-2 rounded bg-primary text-background font-bold">
              Add asset
            </button>
          )}
        </>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-text-secondary border-b border-border">
                  {(['ASSET', ...columns] as const).map((c) => {
                    const sorted = sort?.column === c;
                    return (
                      <th
                        key={c}
                        className={`py-2 pr-4 font-normal ${c === 'ASSET' || TEXT_COLUMNS.includes(c) ? 'text-left' : 'text-right'}`}
                        aria-sort={sorted ? (sort.descending ? 'descending' : 'ascending') : undefined}
                      >
                        <button type="button" onClick={() => setSort(nextSort(sort, c))} className="[text-align:inherit] hover:text-text-primary">
                          {c === 'ASSET' ? 'Asset' : COLUMN_LABEL[c]}
                          {sorted ? (sort.descending ? ' \u25BE' : ' \u25B4') : ''}
                        </button>
                      </th>
                    );
                  })}
                  <th>
                    <span className="sr-only">{editing ? 'Change' : 'Chart'}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  if (typeof row === 'string') {
                    // Just added: the prices are being read.
                    return (
                      <tr key={row} className="border-b border-border/50" data-testid="price-row">
                        <td className="py-2 pr-4 font-bold">{row}</td>
                        <td colSpan={columns.length} className="text-text-secondary">
                          Loading{'\u2026'}
                        </td>
                        <td className="text-right">{editing ? rowControls(row, true, index) : null}</td>
                      </tr>
                    );
                  }
                  const label = (
                    <td className="py-2 pr-4">
                      <span className="font-bold">{row.symbol}</span> <span className="text-text-secondary">{row.name}</span>
                      {reason(row) ? <span className="block text-xs text-text-secondary">{reason(row)}</span> : null}
                    </td>
                  );
                  if (!row.available) {
                    return (
                      <tr key={row.symbol} className="border-b border-border/50" data-testid="price-row">
                        {label}
                        <td colSpan={columns.length} className="text-warning">
                          No longer available
                          {row.loanCount ? `: ${row.loanCount === 1 ? '1 open loan holds' : `${row.loanCount} open loans hold`} it` : ''}
                        </td>
                        <td className="text-right">
                          {editing ? (
                            rowControls(row.symbol, row.removable, index, !row.removable && !panel.list?.assets.includes(row.symbol))
                          ) : row.removable ? (
                            <button type="button" aria-label={`Remove ${row.symbol}`} onClick={() => remove(row.symbol)} className="underline">
                              Remove
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr
                      key={row.symbol}
                      data-testid="price-row"
                      tabIndex={0}
                      aria-label={`${row.name}, press Enter to open the chart`}
                      onDoubleClick={(e) => {
                        if (!(e.target as HTMLElement).closest('button, a')) onOpenChart(row.symbol);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && e.target === e.currentTarget) onOpenChart(row.symbol);
                      }}
                      className="border-b border-border/50 hover:bg-background-tertiary/50"
                    >
                      {label}
                      {columns.map((c) => (
                        <td key={c} data-column={c} className={`pr-4 ${TEXT_COLUMNS.includes(c) ? '' : 'text-right'}`}>
                          <Cell column={c} row={row} ageSeconds={age(row)} />
                        </td>
                      ))}
                      <td className="text-right">
                        {editing ? (
                          rowControls(row.symbol, row.removable, index)
                        ) : (
                          <Link
                            href={chartPath(row.symbol)}
                            aria-label={`Open chart for ${row.name}`}
                            className="underline text-xs whitespace-nowrap"
                          >
                            Open chart
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-text-secondary">
            Double-click a row to open its chart.{seesLoans ? ' Assets that back an open loan are always listed.' : ''}
          </p>
        </>
      )}
      <details className="mt-2 text-xs text-text-secondary">
        <summary className="cursor-pointer">How to read this</summary>
        <p className="mt-1">
          The price shown is the one used to value loans, unless a loan{'\u2019'}s terms name another price source. Those loans are
          marked. {'\u201C'}Stale{'\u201D'} means no approved source has sent a recent price; the last one is shown.
        </p>
      </details>
    </>,
  );
}
