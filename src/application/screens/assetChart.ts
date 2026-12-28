/**
 * Asset chart rules (TSE app_asset_prices_screen_spec.md v0.2.0, S3, S5 and S7): intervals, ranges, the view kept in the
 * page address, and the block of bars that has been read. Pure functions in UTC milliseconds: no React, no I/O.
 */

import {
  MAX_BARS_PER_READ,
  type BarInterval,
  type CatalogueAsset,
  type PriceBar,
  type SeriesSource,
} from '@/application/dtos/marketPrices';
import { sourceName } from './marketPrices';
import { DAY, HOUR, formatDay, formatTime } from './timeChart';

export const INTERVALS: readonly BarInterval[] = ['1h', '4h', '1d', '1w'];
export const INTERVAL_MS: Readonly<Record<BarInterval, number>> = { '1h': HOUR, '4h': 4 * HOUR, '1d': DAY, '1w': 7 * DAY };
/** Weekly bars start on Monday; 1 January 1970 was a Thursday. */
const FIRST_MONDAY = 4 * DAY;

export type ChartRange = '1m' | '3m' | '1y' | 'all' | 'custom';
export const RANGES: readonly ChartRange[] = ['1m', '3m', '1y', 'all', 'custom'];
export const RANGE_LABEL: Readonly<Record<ChartRange, string>> = {
  '1m': '1 month',
  '3m': '3 months',
  '1y': '1 year',
  all: 'All',
  custom: 'Custom',
};
const RANGE_MONTHS = { '1m': 1, '3m': 3, '1y': 12 } as const;

/** S3: each interval's longest range, so that candles stay wide enough to read. Null: no limit. */
const LONGEST: Readonly<Record<BarInterval, '1m' | '3m' | '1y' | null>> = { '1h': '1m', '4h': '3m', '1d': '1y', '1w': null };

export type ChartLayer = 'volume' | 'live' | 'marks';
export const LAYERS: readonly ChartLayer[] = ['volume', 'live', 'marks'];

export interface ChartView {
  readonly interval: BarInterval;
  readonly range: ChartRange;
  readonly source: SeriesSource;
  /** Only for a custom range. */
  readonly from: number | null;
  /** Where the range ends; null: now. */
  readonly to: number | null;
  readonly hidden: readonly ChartLayer[];
  readonly table: boolean;
}

/** Start inclusive, end exclusive. */
export interface Window {
  readonly from: number;
  readonly to: number;
}

export function barStart(time: number, interval: BarInterval): number {
  const step = INTERVAL_MS[interval];
  const origin = interval === '1w' ? FIRST_MONDAY : 0;
  return Math.floor((time - origin) / step) * step + origin;
}

/** The end of the bar that `time` lies in. */
export function barEnd(time: number, interval: BarInterval): number {
  return barStart(time, interval) + INTERVAL_MS[interval];
}

function alignUp(time: number, interval: BarInterval): number {
  const start = barStart(time, interval);
  return start === time ? time : start + INTERVAL_MS[interval];
}

/** The same day of an earlier month, or that month's last day. */
export function monthsBefore(time: number, months: number): number {
  const at = new Date(time);
  const lastDay = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() - months + 1, 0)).getUTCDate();
  const midnight = Date.UTC(at.getUTCFullYear(), at.getUTCMonth() - months, Math.min(at.getUTCDate(), lastDay));
  return midnight + (((time % DAY) + DAY) % DAY);
}

export function rangeOffered(interval: BarInterval, range: ChartRange): boolean {
  const longest = LONGEST[interval];
  if (range === 'custom' || longest === null) return true;
  return range !== 'all' && RANGE_MONTHS[range] <= RANGE_MONTHS[longest];
}

/** The longest any such range can be, so that one that fits still does after it is moved to other months. */
const MOST_DAYS = { '1m': 31, '3m': 92, '1y': 366 } as const;

/** "1 year", or null without a limit. */
export function longestRange(interval: BarInterval): string | null {
  const longest = LONGEST[interval];
  return longest === null ? null : RANGE_LABEL[longest];
}

function tooLong(interval: BarInterval, from: number, to: number): boolean {
  const longest = LONGEST[interval];
  if (longest === null) return (to - from) / INTERVAL_MS[interval] > MAX_BARS_PER_READ;
  return to - from > MOST_DAYS[longest] * DAY;
}

function defaultSource(asset: CatalogueAsset): SeriesSource {
  const policy = asset.policies.includes('house') ? 'house' : asset.policies[0];
  return policy === undefined ? { kind: 'provider', name: asset.providers[0] ?? '' } : { kind: 'policy', name: policy };
}

export function sourceOffered(asset: CatalogueAsset, source: SeriesSource): boolean {
  return (source.kind === 'policy' ? asset.policies : asset.providers).includes(source.name);
}

export function defaultView(asset: CatalogueAsset): ChartView {
  const interval = asset.intervals.includes('1d') ? '1d' : (asset.intervals[0] ?? '1d');
  return {
    interval,
    range: LONGEST[interval] ?? '1y',
    source: defaultSource(asset),
    from: null,
    to: null,
    hidden: [],
    table: false,
  };
}

/** S5 Change Chart View: another interval keeps the range where it can, and otherwise takes the longest it has. */
export function withInterval(view: ChartView, interval: BarInterval): ChartView {
  const fits =
    view.range === 'custom'
      ? view.from !== null && view.to !== null && !tooLong(interval, view.from, view.to)
      : rangeOffered(interval, view.range);
  return fits ? { ...view, interval } : { ...view, interval, range: LONGEST[interval] ?? '1y', from: null };
}

export function withRange(view: ChartView, range: Exclude<ChartRange, 'custom'>): ChartView {
  return { ...view, range, from: null, to: null };
}

/** Whole days, both included. A string: why the dates cannot be used. */
export function withDates(view: ChartView, first: string, last: string, now: number): ChartView | string {
  const from = Date.parse(`${first}T00:00:00Z`);
  const to = Date.parse(`${last}T00:00:00Z`) + DAY;
  if (Number.isNaN(from) || Number.isNaN(to)) return 'Choose both dates.';
  if (from >= to) return 'The first date must not be after the last.';
  if (from > now) return 'The first date is in the future.';
  if (new Date(from).getUTCFullYear() < 2000) return 'Choose a date from 2000 on.';
  if (tooLong(view.interval, from, to)) {
    return `At ${view.interval}, a chart holds at most ${longestRange(view.interval) ?? `${MAX_BARS_PER_READ} bars`}.`;
  }
  return { ...view, range: 'custom', from, to };
}

// The page address (S5) ------------------------------------------------------------------------------------------------

const iso = (time: number) => new Date(time).toISOString().replace('.000Z', 'Z');

/** Only what differs from the default view, so the usual address stays short. */
export function viewToQuery(view: ChartView, asset: CatalogueAsset): string {
  const usual = defaultView(asset);
  const query = new URLSearchParams();
  if (view.interval !== usual.interval) query.set('interval', view.interval);
  if (view.range !== usual.range) query.set('range', view.range);
  if (view.source.kind !== usual.source.kind || view.source.name !== usual.source.name) query.set(view.source.kind, view.source.name);
  if (view.from !== null) query.set('from', iso(view.from));
  if (view.to !== null) query.set('to', iso(view.to));
  if (view.hidden.length > 0) query.set('hide', view.hidden.join(','));
  if (view.table) query.set('show', 'table');
  return query.toString();
}

/** Anything the catalogue does not offer for the asset, or that cannot be read, falls back to the default. */
export function viewFromQuery(text: string, asset: CatalogueAsset): ChartView {
  const query = new URLSearchParams(text);
  const usual = defaultView(asset);
  const time = (name: string) => {
    const at = Date.parse(query.get(name) ?? '');
    return Number.isNaN(at) || new Date(at).getUTCFullYear() < 2000 || new Date(at).getUTCFullYear() > 2199 ? null : at;
  };
  const asked = query.get('interval') as BarInterval | null;
  const interval = asked !== null && asset.intervals.includes(asked) ? asked : usual.interval;
  const kind = query.has('provider') ? 'provider' : 'policy';
  const source: SeriesSource = { kind, name: query.get(kind) ?? '' };
  const hidden = (query.get('hide') ?? '').split(',');
  const base: ChartView = {
    ...usual,
    interval,
    range: LONGEST[interval] ?? '1y',
    source: sourceOffered(asset, source) ? source : usual.source,
    hidden: LAYERS.filter((l) => hidden.includes(l)),
    table: query.get('show') === 'table',
  };
  const range = (query.get('range') ?? usual.range) as ChartRange;
  const [from, to] = [time('from'), time('to')];
  if (range === 'custom') {
    return from !== null && to !== null && from < to && !tooLong(interval, from, to) ? { ...base, range, from, to } : base;
  }
  return { ...base, range: RANGES.includes(range) && rangeOffered(interval, range) ? range : base.range, to };
}

// The window of time on the chart ----------------------------------------------------------------------------------------

/** `now` is any time in the bar in progress. */
export function windowOf(view: ChartView, now: number, firstAvailable: number | null): Window {
  const step = INTERVAL_MS[view.interval];
  const latest = barEnd(now, view.interval);
  const to = view.to === null ? latest : Math.min(alignUp(view.to, view.interval), latest);
  if (view.range === 'custom') return { from: Math.min(barStart(view.from ?? to, view.interval), to - step), to };
  if (view.range === 'all') {
    const longest = to - MAX_BARS_PER_READ * step;
    return { from: firstAvailable === null ? longest : Math.min(to - step, Math.max(longest, barStart(firstAvailable, view.interval))), to };
  }
  return { from: barStart(monthsBefore(to, RANGE_MONTHS[view.range]), view.interval), to };
}

/** The view moved by whole bars, negative for back in time; not past now, nor before the first bar there is. */
export function moveView(view: ChartView, bars: number, now: number, firstAvailable: number | null): ChartView {
  if (view.range === 'all') return view;
  const step = INTERVAL_MS[view.interval];
  const at = windowOf(view, now, firstAvailable);
  const latest = barEnd(now, view.interval);
  const span = at.to - at.from;
  const earliest = firstAvailable === null ? -Infinity : Math.min(at.to, barStart(firstAvailable, view.interval) + span);
  const to = Math.min(latest, Math.max(earliest, at.to + bars * step));
  if (to === at.to) return view;
  if (view.range === 'custom') return { ...view, from: to - span, to };
  return { ...view, to: to === latest ? null : to };
}

// The bars that have been read -------------------------------------------------------------------------------------------

export interface Bar extends PriceBar {
  readonly time: number;
}

/** One unbroken stretch of time whose bars are known, in time order. */
export interface Block extends Window {
  readonly bars: readonly Bar[];
}

export function blockOf(window: Window, bars: readonly PriceBar[]): Block {
  const timed = bars.map((b) => ({ ...b, time: Date.parse(b.periodStart) }));
  return { ...window, bars: timed.filter((b) => b.time >= window.from && b.time < window.to).sort((a, b) => a.time - b.time) };
}

export function touches(a: Window, b: Window): boolean {
  return a.from <= b.to && b.from <= a.to;
}

/**
 * What was read replaces what was known for the same time. A read that does not reach the block replaces all of it. A bar
 * whose period has ended stays unfinished until its closed bar is there: just after the end, the oracle has not stored that
 * yet (SC-AP-05). The bar of the current period goes when the oracle no longer gives it. `current`: that period's start.
 */
export function mergeBlock(block: Block | null, read: Block, current: number): Block {
  if (block === null || !touches(block, read)) return read;
  const priced = new Set(read.bars.filter((b) => b.close !== null).map((b) => b.time));
  const kept = block.bars.filter((b) => !b.closed && b.time < current && b.time >= read.from && b.time < read.to && !priced.has(b.time));
  const known = kept.length === 0 ? read.bars : [...read.bars.filter((b) => !kept.some((k) => k.time === b.time)), ...kept].sort((a, b) => a.time - b.time);
  return {
    from: Math.min(block.from, read.from),
    to: Math.max(block.to, read.to),
    bars: [...block.bars.filter((b) => b.time < read.from), ...known, ...block.bars.filter((b) => b.time >= read.to)],
  };
}

/** The next stretch to read for `window`; older bars come a whole window at a time, so that dragging meets them ready. */
export function missingPart(block: Block, window: Window, interval: BarInterval, firstAvailable: number | null): Window | null {
  if (!touches(block, window)) return window;
  if (window.to > block.to) return { from: block.to, to: window.to };
  const first = firstAvailable === null ? -Infinity : barStart(firstAvailable, interval);
  if (Math.max(window.from, first) >= block.from) return null;
  const span = Math.min(window.to - window.from, MAX_BARS_PER_READ * INTERVAL_MS[interval]);
  return { from: Math.max(first, Math.min(window.from, block.from - span)), to: block.from };
}

/** Where to read from to see how the newest bars have changed: the last closed bar with a market price. */
export function tailStart(block: Block, window: Window): number {
  return Math.max(window.from, block.bars.findLast((b) => b.closed && !b.calculated && b.close !== null)?.time ?? window.from);
}

export function barsIn(block: Block, window: Window): Bar[] {
  return block.bars.filter((b) => b.time >= window.from && b.time < window.to);
}

/** Neighbouring calculated bars as one stretch, for the hatched band. */
export function calculatedRuns(bars: readonly Bar[], step: number): (readonly Bar[])[] {
  const runs: Bar[][] = [];
  for (const bar of bars) {
    if (!bar.calculated || bar.close === null) continue;
    const run = runs.at(-1);
    if (run !== undefined && run[run.length - 1].time + step === bar.time) run.push(bar);
    else runs.push([bar]);
  }
  return runs;
}

// Words -----------------------------------------------------------------------------------------------------------------

/** OKX quotes in USDT, which every price here treats as USD (S8). */
export function quoteOf(source: SeriesSource): string {
  return source.kind === 'provider' && source.name === 'okx' ? 'USDT treated as USD' : 'USD';
}

export function seriesName(source: SeriesSource): string {
  return source.kind === 'policy' ? `${source.name} policy` : sourceName(source.name);
}

/** "28 Dec 2026" for a day, "Week of 21 Dec 2026", "28 Dec 2026 14:00 UTC". */
export function barTitle(bar: Bar, interval: BarInterval): string {
  if (interval === '1w') return `Week of ${formatDay(bar.time)}`;
  return interval === '1d' ? formatDay(bar.time) : `${formatTime(bar.time)} UTC`;
}

export const CALCULATED = 'Calculated: no provider data';

/** What is special about a bar, in words. `current`: start of the period that now lies in. */
export function barNotes(bar: Bar, current: number): string[] {
  return [
    ...(bar.closed ? [] : [bar.time >= current ? 'In progress' : 'Waiting for the closed bar']),
    ...(bar.calculated ? [CALCULATED] : []),
    ...(bar.close === null ? ['No price for this period'] : []),
    ...(bar.corrected ? ['Corrected'] : []),
    ...(bar.backfilled ? ['Backfilled'] : []),
    ...(bar.incomplete ? ['Incomplete'] : []),
  ];
}

const BAR_SOURCE: Readonly<Record<string, string>> = { correction: 'Approved correction', import: 'Approved import' };

export function barSource(bar: Bar): string | null {
  return bar.source === null ? null : (BAR_SOURCE[bar.source] ?? sourceName(bar.source));
}
