'use client';

/**
 * Screen I, asset chart: /market-prices/{symbol} (TSE app_asset_prices_screen_spec.md v0.2.0; BFF spec v0.2.0). One asset's
 * live price, its price history, and the loans that hold it. The page holds one stream. Nothing is kept in the browser; the
 * chosen view is in the page address, so that it can be shared.
 */

import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BarChange, CatalogueAsset, MarketPriceRow, MarketPrices, PriceFrame } from '@/application/dtos/marketPrices';
import { BffError, type IBffClient } from '@/application/ports/IBffClient';
import { viewFromQuery, viewToQuery, type ChartView } from '@/application/screens/assetChart';
import { formatAssetPrice, formatPriceAge, formatSignedPct, sourceName, withLivePrice } from '@/application/screens/marketPrices';
import { HOME_PATH } from '@/application/shell/screenRegister';
import { AssetLoans } from './AssetLoans';
import { PriceSeriesPanel } from './PriceSeriesPanel';
import type { SeriesTimings } from './useAssetSeries';
import { useScreenUpdates } from './useScreenUpdates';

/** The policy behind the live price (E3 sends no other). */
const LIVE_POLICY = 'house';

export interface AssetChartScreenProps {
  readonly client: IBffClient;
  readonly symbol: string;
  /** The page address's query when the page opened. */
  readonly query: string;
  /** Puts the view in the page address. */
  readonly onQuery: (query: string) => void;
  readonly onOpenAsset: (symbol: string, query: string) => void;
  /** The user holds `risk.portfolio.read`. */
  readonly seesLoans: boolean;
  readonly pollMs?: number;
  readonly timings?: Partial<SeriesTimings>;
  readonly now?: () => Date;
}

const TIMINGS: SeriesTimings = { tailMs: 60_000, loadingMs: 10_000, retryMs: 5_000, timeoutMs: 15_000 };
/** Browsers refuse an address that changes too often, as it would while dragging. */
const ADDRESS_MS = 300;

type Catalogue = readonly CatalogueAsset[] | 'unavailable' | 'forbidden' | null;

/** The live price as the page knows it: the BFF's row when the asset is on the user's list, otherwise the stream alone. */
type Headline = Pick<MarketPriceRow, 'price' | 'priceEventTime' | 'stale' | 'divergent' | 'source' | 'change24hPct'>;

function headlineOf(prices: MarketPrices | null, symbol: string, frame: PriceFrame | undefined, connected: boolean): Headline | null {
  if (prices === null) return null;
  const row = prices.assets.find((r) => r.symbol === symbol && r.available);
  // No price in the last read and no stream: an earlier stream's price would be a remembered one (SC-AP-12).
  if (row !== undefined) return row.price === null && !connected ? row : withLivePrice(row, frame);
  // Without a row nothing but the stream vouches for this price, so it goes when the stream does.
  if (frame === undefined || !connected) return null;
  return { price: frame.price, priceEventTime: frame.eventTime, stale: frame.stale, divergent: frame.divergent, source: frame.source, change24hPct: null };
}

export function AssetChartScreen({
  client,
  symbol,
  query,
  onQuery,
  onOpenAsset,
  seesLoans,
  pollMs = 30_000,
  timings,
  now = () => new Date(),
}: AssetChartScreenProps) {
  const [catalogue, setCatalogue] = useState<Catalogue>(null);
  const [prices, setPrices] = useState<MarketPrices | null>(null);
  const [frame, setFrame] = useState<PriceFrame | undefined>(undefined);
  const [clock, setClock] = useState(() => ({ at: now().getTime(), offset: 0 }));
  const [view, setView] = useState<ChartView | null>(null);
  const [reload, setReload] = useState(0);
  const callbacks = useRef({ now, onQuery });
  useEffect(() => {
    callbacks.current = { now, onQuery };
  });
  const times = useMemo(() => ({ ...TIMINGS, ...timings }), [timings]);

  const asset = Array.isArray(catalogue) ? (catalogue as readonly CatalogueAsset[]).find((a) => a.symbol === symbol) : undefined;
  const opened = useRef(query);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), times.timeoutMs);
    let retry: ReturnType<typeof setTimeout> | null = null;
    let left = false;
    client
      .getAssetCatalogue(controller.signal)
      .then(
        (assets) => {
          if (left) return;
          const found = assets.find((a) => a.symbol === symbol);
          if (found !== undefined) setView((v) => v ?? viewFromQuery(opened.current, found));
          setCatalogue(assets);
        },
        (error: unknown) => {
          if (left) return;
          const forbidden = error instanceof BffError && error.forbidden;
          setCatalogue(forbidden ? 'forbidden' : 'unavailable');
          if (!forbidden) retry = setTimeout(() => setReload((n) => n + 1), times.retryMs);
        },
      )
      .finally(() => clearTimeout(timeout));
    return () => {
      left = true;
      clearTimeout(timeout);
      if (retry !== null) clearTimeout(retry);
      controller.abort();
    };
  }, [client, symbol, times, reload]);

  const listeners = useRef(new Set<(change: BarChange) => void>());
  const onBars = useCallback((listener: (change: BarChange) => void) => {
    const all = listeners.current;
    all.add(listener);
    return () => void all.delete(listener);
  }, []);
  const known = asset !== undefined;
  const updates = useScreenUpdates(client, known ? { valuations: false, priceAssets: [symbol], bars: true } : null, {
    onOpen: () => setFrame(undefined),
    onPrice: (sent) => {
      if (sent.asset === symbol) setFrame(sent);
    },
    onBar: (change) => listeners.current.forEach((listener) => listener(change)),
  });

  // The BFF's own figures for the asset: 24-hour change, and its clock for ages.
  useEffect(() => {
    if (!known) return;
    let left = false;
    let controller: AbortController | null = null;
    const read = () => {
      controller?.abort();
      const mine = new AbortController();
      controller = mine;
      const timeout = setTimeout(() => mine.abort(), times.timeoutMs);
      client
        .getMarketPrices(mine.signal)
        .then(
          (result) => {
            if (left || controller !== mine) return;
            const at = callbacks.current.now().getTime();
            setClock({ at, offset: Date.parse(result.timestamp) - at });
            setPrices(result);
          },
          () => {
            if (!left && controller === mine) setPrices(null);
          },
        )
        .finally(() => clearTimeout(timeout));
    };
    read();
    const timer = setInterval(read, pollMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') read();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      left = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      controller?.abort();
    };
  }, [client, known, pollMs, times, updates.reconnects]);

  useEffect(() => {
    const timer = setInterval(() => setClock((c) => ({ ...c, at: callbacks.current.now().getTime() })), 1000);
    return () => clearInterval(timer);
  }, []);

  const address = view !== null && asset !== undefined ? viewToQuery(view, asset) : null;
  const written = useRef<string | null>(null);
  useEffect(() => {
    if (address === null || address === (written.current ?? opened.current)) return;
    const timer = setTimeout(() => {
      written.current = address;
      callbacks.current.onQuery(address);
    }, ADDRESS_MS);
    return () => clearTimeout(timer);
  }, [address]);

  const headline = headlineOf(prices, symbol, frame, updates.connection === 'live');
  const price = headline?.price ?? null;
  const stale = headline?.stale ?? false;
  const source = headline?.source ?? null;
  const decimals = asset?.priceDecimals ?? 2;
  const live =
    price === null
      ? null
      : {
          value: Number(price),
          text: formatAssetPrice(price, decimals),
          label: `${stale ? 'Stale' : updates.connection === 'live' ? 'Live' : 'Last'}, ${sourceName(source)}`,
        };

  const crumbs = (
    <nav aria-label="Breadcrumb" className="text-text-secondary">
      <Link href={HOME_PATH} className="underline">
        Portfolio Overview
      </Link>{' '}
      / Market Prices / <span aria-current="page">{symbol}</span>
    </nav>
  );
  const page = (children: React.ReactNode) => (
    <div className="max-w-[1600px] mx-auto p-4 font-mono text-sm text-text-primary space-y-4">
      {crumbs}
      {children}
    </div>
  );

  if (catalogue === null) {
    return page(
      <p role="status" className="text-text-secondary">
        Loading {symbol}
        {'\u2026'}
      </p>,
    );
  }
  if (catalogue === 'forbidden') return page(<p role="alert">You do not have permission to view market prices</p>);
  if (catalogue === 'unavailable') {
    return page(
      <section>
        <p role="alert" className="mb-3">
          Prices are unavailable. Nothing is estimated or remembered here.
        </p>
        <button type="button" onClick={() => setReload((n) => n + 1)} className="px-3 py-1 rounded border border-border">
          Retry
        </button>
      </section>,
    );
  }
  if (asset === undefined || view === null) {
    return page(
      <section>
        <h1 className="text-xl mb-3">Asset not found</h1>
        <p>
          There is no asset called {symbol} in the catalogue.{' '}
          <Link href={HOME_PATH} className="underline">
            Back to Portfolio Overview
          </Link>
        </p>
      </section>,
    );
  }

  const nowMs = clock.at + clock.offset;
  const age = headline === null || headline.priceEventTime === null ? null : Math.max(0, (nowMs - Date.parse(headline.priceEventTime)) / 1000);
  const change = headline?.change24hPct ?? null;
  const row = prices?.assets.find((r) => r.symbol === symbol);
  return page(
    <>
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <h1 className="text-xl font-bold">{asset.name}</h1>
        <label className="flex items-center gap-2">
          <span className="text-text-secondary">Asset</span>
          <select
            value={symbol}
            onChange={(e) => onOpenAsset(e.target.value, address ?? '')}
            className="bg-background-tertiary border border-border rounded px-2 py-1"
          >
            {catalogue.map((a) => (
              <option key={a.symbol} value={a.symbol}>
                {a.symbol}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1" data-testid="headline">
          {headline === null || headline.price === null || age === null ? (
            <span className="text-text-secondary">No live price</span>
          ) : (
            <>
              <span className={`text-2xl font-bold ${stale ? 'text-text-secondary' : ''}`}>{formatAssetPrice(headline.price, decimals)}</span>
              {change === null ? null : (
                <span className={stale ? 'text-text-secondary' : change > 0 ? 'text-primary' : change < 0 ? 'text-danger-light' : ''}>
                  {change > 0 ? '\u25B2 ' : change < 0 ? '\u25BC ' : ''}
                  {formatSignedPct(change)} in 24 h
                </span>
              )}
              {stale ? (
                <span className="text-warning">
                  <span className="px-1.5 py-0.5 mr-1 rounded border border-warning text-xs">Stale</span>
                  {formatPriceAge(age)}
                </span>
              ) : (
                <span className="text-text-secondary">{formatPriceAge(age)} ago</span>
              )}
              <span className="text-text-secondary">{sourceName(source)}, USD</span>
              {headline.divergent ? <span className="text-warning">Sources disagree, using {sourceName(source)}</span> : null}
            </>
          )}
        </div>
      </header>
      {updates.connection === 'lost' ? (
        <p role="status" className="px-3 py-2 rounded bg-warning text-black">
          Reconnecting, prices are ageing
        </p>
      ) : null}
      {source === 'synthetic' ? <p className="px-3 py-2 rounded bg-warning text-black">Synthetic prices. Not from any market.</p> : null}
      <PriceSeriesPanel
        client={client}
        asset={asset}
        view={view}
        onView={setView}
        nowMs={nowMs}
        live={live}
        reconnects={updates.reconnects}
        onBars={onBars}
        timings={times}
      />
      {seesLoans ? (
        <AssetLoans
          client={client}
          asset={asset}
          shownPolicy={LIVE_POLICY}
          // Loan collateral is always on the BFF's list, so an asset that is not there backs no loan.
          loanCount={prices?.loanDataStatus === 'AVAILABLE' ? (row?.loanCount ?? 0) : null}
          stale={row?.loanFiguresStale ?? null}
          pollMs={pollMs}
          timeoutMs={times.timeoutMs}
        />
      ) : null}
      <details className="text-xs text-text-secondary">
        <summary className="cursor-pointer">How to read this</summary>
        <p className="mt-1">
          Candles come from one source at a time. A hatched stretch with a dashed line has no price from any approved source: the line
          repeats the last price before it. The bar marked {'\u201C'}In progress{'\u201D'} will change until its period ends and is never used
          in a risk figure. The live price can come from another provider than the candles, so the two can differ slightly.
        </p>
      </details>
    </>,
  );
}
