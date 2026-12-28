'use client';

/**
 * The bars behind the asset chart (TSE app_asset_prices_screen_spec.md S3 Refresh Expectations, S5 and S7). Reads what the
 * chart's window needs, one request at a time, and keeps it in step with the oracle. Nothing is filled or estimated here.
 */

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  MAX_BARS_PER_READ,
  type BarChange,
  type BarInterval,
  type PriceSeries,
  type SeriesSource,
} from '@/application/dtos/marketPrices';
import { BffError } from '@/application/ports/IBffClient';
import type { IMarketPricesClient } from '@/application/ports/IMarketPricesClient';
import {
  INTERVAL_MS,
  barStart,
  blockOf,
  mergeBlock,
  missingPart,
  tailStart,
  touches,
  type Block,
  type Window,
} from '@/application/screens/assetChart';

export interface SeriesRequest {
  readonly symbol: string;
  readonly interval: BarInterval;
  readonly source: SeriesSource;
}

export interface SeriesTimings {
  /** The bar in progress is read again this often. */
  readonly tailMs: number;
  /** History that is still loading is read again this often. */
  readonly loadingMs: number;
  readonly retryMs: number;
  readonly timeoutMs: number;
}

/** A series as read; `window` is the one it was last asked for. */
export interface HeldSeries {
  readonly key: string;
  readonly request: SeriesRequest;
  readonly block: Block;
  readonly window: Window;
  readonly firstAvailable: number | null;
  readonly loadingHistory: boolean;
  readonly stale: boolean;
  /** End of the last closed bar with a market price. */
  readonly latest: number | null;
}

export type SeriesProblem = 'unavailable' | 'forbidden' | 'not-offered' | 'not-found';

export interface AssetSeries {
  /** What to draw. While another series is being read this is still the one before it (S5 Change Chart View). */
  readonly shown: HeldSeries | null;
  /** The bars on the chart are not all those asked for yet. */
  readonly reading: boolean;
  readonly problem: SeriesProblem | null;
  readonly retry: () => void;
}

type JobKind = 'whole' | 'part' | 'changed' | 'tail';
interface Job extends Window {
  readonly kind: JobKind;
}
interface Todo {
  whole: boolean;
  tail: boolean;
  changed: Window | null;
}

const nothing = (): Todo => ({ whole: false, tail: false, changed: null });
const iso = (time: number) => new Date(time).toISOString().replace('.000Z', 'Z');

function problemOf(error: unknown): SeriesProblem {
  if (error instanceof BffError) {
    if (error.forbidden) return 'forbidden';
    if (error.error === 'SERIES_NOT_OFFERED') return 'not-offered';
    if (error.error === 'NOT_FOUND') return 'not-found';
  }
  return 'unavailable';
}

/** The next read, or null when nothing is left to do. Takes what it does off the list. */
function nextJob(held: HeldSeries | null, window: Window, interval: BarInterval, latestEnd: number, todo: Todo): Job | null {
  if (held === null || todo.whole || !touches(held.block, window)) {
    Object.assign(todo, nothing());
    return { kind: 'whole', ...window };
  }
  const missing = missingPart(held.block, window, interval, held.firstAvailable);
  if (missing !== null && missing.to === held.block.from) return { kind: 'part', ...missing };
  if (missing !== null) {
    // A new period began. Read from the last closed bar, because only that says how old the series is.
    todo.tail = false;
    return { kind: 'tail', from: tailStart(held.block, window), to: window.to };
  }
  if (todo.changed !== null) {
    const from = Math.max(held.block.from, barStart(todo.changed.from, interval));
    const to = Math.min(held.block.to, todo.changed.to);
    todo.changed = null;
    if ((to - from) / INTERVAL_MS[interval] > MAX_BARS_PER_READ) return { kind: 'whole', ...window };
    if (from < to) return { kind: 'changed', from, to };
  }
  if (todo.tail) {
    todo.tail = false;
    // The chart may have been moved away from now since this was asked for.
    if (window.to >= latestEnd) return { kind: 'tail', from: tailStart(held.block, window), to: window.to };
  }
  return null;
}

function hold(before: HeldSeries | null, key: string, request: SeriesRequest, window: Window, job: Job, latestEnd: number, read: PriceSeries): HeldSeries {
  const same = before !== null && before.key === key && job.kind !== 'whole' ? before : null;
  // Only a read that reaches the present, and holds a closed bar, can say how old the series is.
  const current = job.to >= latestEnd && (read.latestEventTime !== null || same === null);
  const loading = read.historyStatus === 'LOADING';
  return {
    key,
    request,
    window,
    block: mergeBlock(same?.block ?? null, blockOf(job, read.bars), latestEnd - INTERVAL_MS[request.interval]),
    firstAvailable: read.firstAvailable !== null ? Date.parse(read.firstAvailable) : (same?.firstAvailable ?? null),
    // A read of one part says nothing about history that is still being loaded for another.
    loadingHistory: loading || (same?.loadingHistory ?? false),
    stale: current ? read.stale : (same?.stale ?? false),
    latest: current && read.latestEventTime !== null ? Date.parse(read.latestEventTime) : (same?.latest ?? null),
  };
}

export interface AssetSeriesInput {
  readonly client: IMarketPricesClient;
  readonly request: SeriesRequest;
  readonly windowFor: (firstAvailable: number | null) => Window;
  /** End of the bar in progress. */
  readonly latestEnd: number;
  /** A change means that the stream was lost and is back, so changes may have been missed. */
  readonly reconnects: number;
  /** Passes on the `bar` events of the page's stream; answers how to stop. */
  readonly onBars: (listener: (change: BarChange) => void) => () => void;
  readonly timings: SeriesTimings;
}

export function useAssetSeries({ client, request, windowFor, latestEnd, reconnects, onBars, timings }: AssetSeriesInput): AssetSeries {
  const { symbol, interval, source } = request;
  const key = JSON.stringify([symbol, interval, source.kind, source.name]);
  const [held, setHeld] = useState<HeldSeries | null>(null);
  const [failure, setFailure] = useState<{ key: string; problem: SeriesProblem } | null>(null);
  const [turn, look] = useReducer((n: number) => n + 1, 0);
  const todo = useRef<Todo>(nothing());
  const running = useRef<AbortController | null>(null);

  const mine = held?.key === key ? held : null;
  const problem = failure?.key === key ? failure.problem : null;
  const { from, to } = windowFor(mine?.firstAvailable ?? null);
  const follows = to >= latestEnd;

  // Another series, or leaving the page: what is still being read is no longer wanted.
  useEffect(
    () => () => {
      running.current?.abort();
      running.current = null;
      todo.current = nothing();
    },
    [client, key],
  );

  useEffect(() => {
    if (running.current !== null || problem !== null) return;
    const window = { from, to };
    const job = nextJob(mine, window, interval, latestEnd, todo.current);
    if (job === null) return;
    const controller = new AbortController();
    running.current = controller;
    const timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), timings.timeoutMs);
    const wanted = { symbol, interval, source };
    client
      .getAssetPriceSeries({ ...wanted, from: iso(job.from), to: iso(job.to), includeForming: job.to >= latestEnd }, controller.signal)
      .then(
        (read) => {
          if (running.current !== controller) return;
          running.current = null;
          setHeld((before) => hold(before, key, wanted, window, job, latestEnd, read));
          look();
        },
        (error: unknown) => {
          if (running.current !== controller) return;
          running.current = null;
          // SC-AP-12: no remembered price either.
          setHeld(null);
          setFailure({ key, problem: problemOf(error) });
        },
      )
      .finally(() => clearTimeout(timer));
  }, [client, key, symbol, interval, source, mine, problem, from, to, latestEnd, turn, timings.timeoutMs]);

  const retry = useCallback(() => setFailure(null), []);
  useEffect(() => {
    if (problem !== 'unavailable') return;
    const timer = setTimeout(retry, timings.retryMs);
    return () => clearTimeout(timer);
  }, [problem, retry, timings.retryMs]);

  useEffect(() => {
    if (!follows) return;
    const timer = setInterval(() => {
      todo.current.tail = true;
      look();
    }, timings.tailMs);
    return () => clearInterval(timer);
  }, [follows, timings.tailMs]);

  const readAll = useCallback(() => {
    todo.current.whole = true;
    look();
  }, []);

  const loadingHistory = mine?.loadingHistory ?? false;
  useEffect(() => {
    if (!loadingHistory) return;
    const timer = setInterval(readAll, timings.loadingMs);
    return () => clearInterval(timer);
  }, [loadingHistory, readAll, timings.loadingMs]);

  // SC-AP-13 and "return to a hidden tab": changes may have been missed anywhere on the chart, so all of it is read.
  const seenReconnects = useRef(reconnects);
  useEffect(() => {
    if (seenReconnects.current === reconnects) return;
    seenReconnects.current = reconnects;
    readAll();
  }, [reconnects, readAll]);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') readAll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [readAll]);

  // The stream reports policies' series only; a provider's own bars are kept up by the regular read of the newest ones.
  useEffect(
    () =>
      onBars((change) => {
        if (change.asset !== symbol || change.interval !== interval) return;
        if (source.kind !== 'policy' || change.policy !== source.name) return;
        const start = Date.parse(change.periodStart);
        const end = Date.parse(change.periodEnd);
        if (!(start < end)) return;
        const waiting = todo.current.changed;
        todo.current.changed = {
          from: Math.min(start, waiting?.from ?? start),
          to: Math.max(end, waiting?.to ?? end),
        };
        look();
      }),
    [onBars, symbol, interval, source.kind, source.name],
  );

  const window = { from, to };
  const overlaps = mine !== null && mine.block.from < to && from < mine.block.to;
  const shown = problem !== null ? null : overlaps ? { ...mine, window } : held;
  const complete = mine !== null && overlaps && missingPart(mine.block, window, interval, mine.firstAvailable) === null;
  return { shown, reading: problem === null && !complete, problem, retry };
}
