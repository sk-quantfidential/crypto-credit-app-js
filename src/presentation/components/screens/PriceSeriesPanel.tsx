'use client';

/** The asset chart with its controls, bar details, legend and table (TSE app_asset_prices_screen_spec.md S3, S5 and S7). */

import React, { useCallback, useMemo, useRef, useState } from 'react';
import type { BarChange, CatalogueAsset } from '@/application/dtos/marketPrices';
import type { IMarketPricesClient } from '@/application/ports/IMarketPricesClient';
import {
  INTERVALS,
  INTERVAL_MS,
  RANGES,
  RANGE_LABEL,
  barEnd,
  barNotes,
  barSource,
  barStart,
  barTitle,
  barsIn,
  longestRange,
  moveView,
  quoteOf,
  rangeOffered,
  seriesName,
  windowOf,
  withDates,
  withInterval,
  withRange,
  type Bar,
  type ChartLayer,
  type ChartRange,
  type ChartView,
} from '@/application/screens/assetChart';
import { formatAssetPrice, formatFull, formatPriceAge, formatShort } from '@/application/screens/marketPrices';
import { formatDay } from '@/application/screens/timeChart';
import { CandleChart, CALCULATED_COLOUR, FELL, LIVE, MARK, PROGRESS, ROSE, type LivePrice } from './CandleChart';
import { useAssetSeries, type SeriesProblem, type SeriesTimings } from './useAssetSeries';

export interface PriceSeriesPanelProps {
  readonly client: IMarketPricesClient;
  readonly asset: CatalogueAsset;
  readonly view: ChartView;
  readonly onView: (view: ChartView) => void;
  /** The BFF's time, in milliseconds. */
  readonly nowMs: number;
  readonly live: LivePrice | null;
  readonly reconnects: number;
  readonly onBars: (listener: (change: BarChange) => void) => () => void;
  readonly timings: SeriesTimings;
}

const BUTTON = 'px-3 py-1 rounded border disabled:opacity-40';
const toggle = (on: boolean) => `${BUTTON} ${on ? 'border-primary text-primary' : 'border-border enabled:hover:border-border-light'}`;
const LAYER_LABEL: Readonly<Record<ChartLayer, string>> = { volume: 'Volume', live: 'Live price', marks: 'Data marks' };

const PROBLEM: Readonly<Record<SeriesProblem, string>> = {
  unavailable: 'Prices are unavailable. Nothing is estimated or remembered here.',
  forbidden: 'You do not have permission to view market prices',
  'not-offered': 'There is no history for this series. Choose another one.',
  'not-found': 'The Pricing Oracle does not know this asset.',
};

function Volume({ bar, symbol }: { bar: Bar; symbol: string }) {
  const full = `${formatFull(bar.volume)} ${symbol}`;
  return (
    <span tabIndex={0} title={full} aria-label={full}>
      {formatShort(bar.volume)}
    </span>
  );
}

function Details({ bar, asset, interval, current }: { current: number; bar: Bar | undefined; asset: CatalogueAsset; interval: ChartView['interval'] }) {
  if (bar === undefined) return <div className="min-h-11" data-testid="bar-details" />;
  const source = barSource(bar);
  const notes = barNotes(bar, current);
  return (
    <div className="min-h-11" data-testid="bar-details">
      <div className="flex flex-wrap gap-x-4">
        <span className="font-bold">{barTitle(bar, interval)}</span>
        {bar.close === null
          ? null
          : ([['Open', bar.open], ['High', bar.high], ['Low', bar.low], ['Close', bar.close]] as const).map(([label, value]) => (
              <span key={label}>
                <span className="text-text-secondary">{label}</span> {formatAssetPrice(value, asset.priceDecimals)}
              </span>
            ))}
        {bar.close === null || bar.calculated ? null : (
          <span>
            <span className="text-text-secondary">Volume</span> <Volume bar={bar} symbol={asset.symbol} />
          </span>
        )}
      </div>
      <div className="text-xs text-text-secondary">
        {[source, bar.version > 0 ? `version ${bar.version}` : null].filter((t) => t !== null).join(', ')}
        {notes.length > 0 ? (
          <span className="text-warning">
            {source !== null || bar.version > 0 ? ', ' : ''}
            {notes.join(', ')}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function Legend({ bars, hidden }: { bars: readonly Bar[]; hidden: readonly ChartLayer[] }) {
  const item = (colour: string, sign: string, words: string) => (
    <span key={words}>
      <b aria-hidden="true" style={{ color: colour }}>
        {sign}
      </b>{' '}
      {words}
    </span>
  );
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-xs text-text-secondary" data-testid="legend">
      {item(ROSE, '\u25A0', 'Rose')}
      {item(FELL, '\u25A0', 'Fell')}
      {item(PROGRESS, '\u25A1', 'In progress')}
      {item(CALCULATED_COLOUR, '\u2505', 'Calculated: no provider data, the last price is repeated')}
      {hidden.includes('marks') ? null : (
        <>
          {item(MARK.corrected, 'C', 'Corrected')}
          {item(MARK.incomplete, 'I', 'Incomplete')}
          {item(MARK.backfilled, '\u25AC', 'Backfilled from another provider')}
        </>
      )}
      {bars.length > 0 && !hidden.includes('live') ? item(LIVE, '\u2505', 'Live price') : null}
    </div>
  );
}

function BarTable({ bars, asset, interval, name, current }: { current: number; bars: readonly Bar[]; asset: CatalogueAsset; interval: ChartView['interval']; name: string }) {
  return (
    <div className="max-h-[560px] overflow-auto" tabIndex={0} role="region" aria-label="Price table">
      <table className="w-full">
        <caption className="sr-only">
          {asset.name}, {name}, newest first
        </caption>
        <thead className="sticky top-0 bg-background-secondary">
          <tr className="text-text-secondary border-b border-border">
            {['Start (UTC)', 'Open', 'High', 'Low', 'Close', 'Volume', 'Source', 'Version', 'Notes'].map((h, i) => (
              <th key={h} className={`py-2 pr-4 font-normal ${i > 0 && i < 6 ? 'text-right' : 'text-left'}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...bars].reverse().map((bar) => (
            <tr key={bar.time} className="border-b border-border/50" data-testid="bar-row">
              <td className="py-1 pr-4 whitespace-nowrap">{barTitle(bar, interval).replace(' UTC', '')}</td>
              {[bar.open, bar.high, bar.low, bar.close].map((value, i) => (
                <td key={i} className="pr-4 text-right">
                  {formatAssetPrice(value, asset.priceDecimals)}
                </td>
              ))}
              <td className="pr-4 text-right">{bar.calculated ? formatFull(null) : formatFull(bar.volume)}</td>
              <td className="pr-4">{barSource(bar)}</td>
              <td className="pr-4">{bar.version > 0 ? bar.version : ''}</td>
              <td>{barNotes(bar, current).join(', ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const day = (time: number) => new Date(time).toISOString().slice(0, 10);

function CustomDates({ view, from, to, nowMs, onView }: { view: ChartView; from: number; to: number; nowMs: number; onView: (view: ChartView) => void }) {
  const [first, setFirst] = useState(day(from));
  const [last, setLast] = useState(day(to - 1));
  const [problem, setProblem] = useState<string | null>(null);
  const longest = longestRange(view.interval);
  const field = 'bg-background-tertiary border border-border rounded px-2 py-1 [color-scheme:dark]';
  return (
    <form
      noValidate
      aria-label="Custom dates"
      className="flex flex-wrap items-center gap-3 mb-3"
      onSubmit={(e) => {
        e.preventDefault();
        const next = withDates(view, first, last, nowMs);
        setProblem(typeof next === 'string' ? next : null);
        if (typeof next !== 'string') onView(next);
      }}
    >
      <label className="flex items-center gap-2">
        First day
        <input type="date" value={first} max={day(nowMs)} onChange={(e) => setFirst(e.target.value)} className={field} />
      </label>
      <label className="flex items-center gap-2">
        Last day
        <input type="date" value={last} max={day(nowMs)} onChange={(e) => setLast(e.target.value)} className={field} />
      </label>
      <button type="submit" className={toggle(false)}>
        Show
      </button>
      <span className="text-xs text-text-secondary">
        UTC{longest === null ? '' : `, at most ${longest} at ${view.interval}`}
      </span>
      {problem !== null ? (
        <span role="alert" className="text-warning">
          {problem}
        </span>
      ) : null}
    </form>
  );
}

export function PriceSeriesPanel({ client, asset, view, onView, nowMs, live, reconnects, onBars, timings }: PriceSeriesPanelProps) {
  const [choosing, setChoosing] = useState(false);
  const [cursor, setCursor] = useState<number | null>(null);
  /** The view when the drag began; what is on the screen follows the pointer from there. */
  const dragged = useRef<ChartView | null>(null);

  const latestEnd = barEnd(nowMs, view.interval);
  const windowFor = useCallback((firstAvailable: number | null) => windowOf(view, latestEnd - 1, firstAvailable), [view, latestEnd]);
  const request = useMemo(() => ({ symbol: asset.symbol, interval: view.interval, source: view.source }), [asset.symbol, view.interval, view.source]);
  const { shown, reading, problem, retry } = useAssetSeries({ client, request, windowFor, latestEnd, reconnects, onBars, timings });

  const [shownFrom, shownTo] = [shown?.window.from ?? 0, shown?.window.to ?? 0];
  const block = shown?.block;
  const bars = useMemo(() => (block === undefined ? [] : barsIn(block, { from: shownFrom, to: shownTo })), [block, shownFrom, shownTo]);
  const window = useMemo(() => ({ from: shownFrom, to: shownTo }), [shownFrom, shownTo]);

  const change = (next: ChartView) => {
    setCursor(null);
    setChoosing(false);
    onView(next);
  };
  const first = shown?.firstAvailable ?? null;
  // The chart is redrawn only when what it shows changes, not each second with the price's age: these stay the same.
  const latest = useRef({ view, onView, first, bars, latestEnd, reading });
  React.useEffect(() => {
    latest.current = { view, onView, first, bars, latestEnd, reading };
  });
  const move = useCallback((from: ChartView, by: number) => {
    const at = latest.current;
    const next = moveView(from, by, at.latestEnd - 1, at.first);
    if (next !== at.view) at.onView(next);
  }, []);
  const onDrag = useCallback(
    (by: number) => {
      dragged.current ??= latest.current.view;
      setCursor(null);
      move(dragged.current, by);
    },
    [move],
  );
  const onDragEnd = useCallback(() => {
    dragged.current = null;
  }, []);
  const onStep = useCallback(
    (step: number) => {
      const { bars: all, view: now } = latest.current;
      if (all.length === 0) return;
      // The bar last stepped to is still being read: the next step waits for it.
      if (latest.current.reading && cursor !== null && !all.some((b) => b.time === cursor)) return;
      const from = cursor === null ? all.length - 1 : Math.max(0, all.findLastIndex((b) => b.time <= cursor));
      const to = from + step;
      if (to >= 0 && to < all.length) {
        setCursor(all[to].time);
        return;
      }
      // Past the edge the chart moves along, unless it is already at the first bar there is, or at now.
      if (moveView(now, step, latest.current.latestEnd - 1, latest.current.first) === now) {
        setCursor(all[to < 0 ? 0 : all.length - 1].time);
        return;
      }
      move(now, step);
      setCursor(all[from].time + step * INTERVAL_MS[now.interval]);
    },
    [cursor, move],
  );

  const interval = shown?.request.interval ?? view.interval;
  const source = shown?.request.source ?? view.source;
  const name = seriesName(source);
  const current = barStart(nowMs, interval);
  // A bar that is still being read shows nothing, never another bar's values.
  const chosen = cursor === null ? bars.at(-1) : bars.find((b) => b.time === cursor);
  const follows = shown !== null && shown.window.to >= barEnd(nowMs, interval);
  const cursorText =
    chosen === undefined
      ? cursor === null
        ? 'No bars'
        : 'No bar here yet'
      : [
          barTitle(chosen, interval),
          ...(chosen.close === null
            ? []
            : [
                `open ${formatAssetPrice(chosen.open, asset.priceDecimals)}`,
                `high ${formatAssetPrice(chosen.high, asset.priceDecimals)}`,
                `low ${formatAssetPrice(chosen.low, asset.priceDecimals)}`,
                `close ${formatAssetPrice(chosen.close, asset.priceDecimals)}`,
              ]),
          ...barNotes(chosen, current),
        ].join(', ');
  const at = windowOf(view, latestEnd - 1, first);
  const beginsLater = shown !== null && first !== null && first > shown.window.from;
  const synthetic = bars.some((b) => b.source === 'synthetic');

  return (
    <section aria-label="Price chart" aria-busy={reading} className="bg-background-secondary border border-border rounded p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 mb-3">
        <div role="group" aria-label="Interval" className="flex flex-wrap items-center gap-2">
          <span className="text-text-secondary">Bars</span>
          {INTERVALS.map((i) => {
            const offered = asset.intervals.includes(i);
            return (
              <button
                key={i}
                type="button"
                aria-pressed={view.interval === i}
                disabled={!offered}
                title={offered ? undefined : `Not offered for ${asset.symbol}`}
                onClick={() => change(withInterval(view, i))}
                className={toggle(view.interval === i)}
              >
                {i}
              </button>
            );
          })}
        </div>
        <div role="group" aria-label="Range" className="flex flex-wrap items-center gap-2">
          <span className="text-text-secondary">Range</span>
          {RANGES.map((r: ChartRange) => {
            const offered = rangeOffered(view.interval, r);
            const on = r === 'custom' ? choosing || view.range === r : !choosing && view.range === r;
            return (
              <button
                key={r}
                type="button"
                aria-pressed={on}
                aria-expanded={r === 'custom' ? choosing : undefined}
                disabled={!offered}
                title={offered ? undefined : `Too many bars at ${view.interval}`}
                onClick={() => (r === 'custom' ? setChoosing(!choosing) : change(withRange(view, r)))}
                className={toggle(on)}
              >
                {RANGE_LABEL[r]}
              </button>
            );
          })}
        </div>
        <label className="flex items-center gap-2">
          <span className="text-text-secondary">Series</span>
          <select
            value={`${view.source.kind}:${view.source.name}`}
            onChange={(e) => {
              const [kind, ...rest] = e.target.value.split(':');
              change({ ...view, source: { kind: kind as 'policy' | 'provider', name: rest.join(':') } });
            }}
            className="bg-background-tertiary border border-border rounded px-2 py-1"
          >
            {([['policy', asset.policies], ['provider', asset.providers]] as const).flatMap(([kind, names]) =>
              names.map((n) => (
                <option key={`${kind}:${n}`} value={`${kind}:${n}`}>
                  {seriesName({ kind, name: n })}
                </option>
              )),
            )}
          </select>
        </label>
      </div>
      {choosing ? <CustomDates key={view.interval} view={view} from={at.from} to={at.to} nowMs={nowMs} onView={change} /> : null}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mb-3">
        {(Object.keys(LAYER_LABEL) as ChartLayer[]).map((l) => (
          <label key={l} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={!view.hidden.includes(l)}
              onChange={() => onView({ ...view, hidden: view.hidden.includes(l) ? view.hidden.filter((h) => h !== l) : [...view.hidden, l] })}
            />
            {LAYER_LABEL[l]}
          </label>
        ))}
        <label className="flex items-center gap-2 text-text-secondary">
          <input type="checkbox" disabled /> Margin trigger price (not available yet)
        </label>
        <button type="button" onClick={() => onView({ ...view, table: !view.table })} className={`${toggle(false)} ml-auto`}>
          {view.table ? 'Show as chart' : 'Show as table'}
        </button>
      </div>

      {problem !== null ? (
        <div className="py-10 text-center">
          <p role="alert" className="mb-3">
            {PROBLEM[problem]}
          </p>
          {problem === 'forbidden' ? null : (
            <button type="button" onClick={retry} className={toggle(false)}>
              Retry
            </button>
          )}
        </div>
      ) : shown === null ? (
        <div className="h-[460px] rounded bg-background-tertiary/40">
          <p className="sr-only" role="status">
            Loading the chart
          </p>
        </div>
      ) : (
        <>
          {synthetic ? <p className="mb-3 px-3 py-2 rounded bg-warning text-black">Synthetic prices. Not from any market.</p> : null}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-1 text-xs text-text-secondary" data-testid="series-line">
            <span>
              {asset.symbol}, {name}, {quoteOf(source)}, UTC
            </span>
            {follows && shown.stale && shown.latest !== null ? (
              <span className="text-warning">
                <span className="px-1.5 py-0.5 mr-1 rounded border border-warning">Stale</span>
                last bar ended {formatPriceAge((nowMs - shown.latest) / 1000)} ago
              </span>
            ) : null}
            {shown.loadingHistory ? (
              <span role="status" className="text-warning">
                Loading history
              </span>
            ) : reading ? (
              <span role="status">Loading{'\u2026'}</span>
            ) : null}
          </div>
          {view.table ? (
            <BarTable current={current} bars={bars} asset={asset} interval={interval} name={name} />
          ) : (
            <>
              <Details bar={chosen} asset={asset} interval={interval} current={current} />
              <CandleChart
                name={asset.name}
                symbol={asset.symbol}
                interval={interval}
                bars={bars}
                window={window}
                current={current}
                hidden={view.hidden}
                live={follows && !view.hidden.includes('live') ? live : null}
                cursor={cursor}
                cursorText={cursorText}
                onCursor={setCursor}
                onStep={onStep}
                onDrag={onDrag}
                onDragEnd={onDragEnd}
              />
            </>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-text-secondary">
            <span data-testid="range-line">
              {formatDay(shown.window.from)} to {formatDay(shown.window.to - 1)}, UTC.
              {view.table || view.range === 'all' ? '' : ' Drag the chart to move back in time.'}
            </span>
            {beginsLater ? <span className="text-warning">Data starts on {formatDay(first)}</span> : null}
            {bars.length === 0 && !reading && !shown.loadingHistory ? <span className="text-warning">No bars in this range</span> : null}
            {follows ? null : (
              <button
                type="button"
                onClick={() => change(moveView(view, (latestEnd - at.to) / INTERVAL_MS[view.interval], latestEnd - 1, first))}
                className="underline"
              >
                Back to now
              </button>
            )}
          </div>
          {view.table ? null : <Legend bars={bars} hidden={view.hidden} />}
        </>
      )}
    </section>
  );
}
