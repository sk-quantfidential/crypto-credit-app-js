'use client';

/**
 * The page's one live stream (TSE market_data_delivery_paths.md E3; screen spec S7 Loading Behaviour: one stream, shared by
 * the panel and its host screen).
 */

import { useEffect, useRef, useState } from 'react';
import type { UpdateHandlers, UpdateRequest } from '@/application/dtos/marketPrices';
import type { IMarketPricesClient } from '@/application/ports/IMarketPricesClient';

export type Connection = 'connecting' | 'live' | 'lost';

export interface ScreenUpdates {
  readonly connection: Connection;
  /** How often the stream has come back after a loss: a change means updates may have been missed. */
  readonly reconnects: number;
}

const FIRST_RETRY_MS = 5_000;
const LONGEST_RETRY_MS = 60_000;
/** E2: the BFF sends a heartbeat every 15 seconds, and a stream this long without one counts as disconnected. */
const SILENT_MS = 45_000;

/** `request` null: not yet known what to ask for, so no stream is opened. A changed request opens a new one. */
export function useScreenUpdates(
  client: IMarketPricesClient,
  request: UpdateRequest | null,
  /** `onOpen`: every time a stream opens. What an earlier one sent is no longer current. */
  handlers: Pick<UpdateHandlers, 'onValuation' | 'onPrice' | 'onBar' | 'onOpen'>,
  firstRetryMs = FIRST_RETRY_MS,
  silentMs = SILENT_MS,
): ScreenUpdates {
  const [connection, setConnection] = useState<Connection>('connecting');
  const [reconnects, setReconnects] = useState(0);
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  // The order of the assets makes no difference to the stream, so reordering the panel keeps it open.
  const key = request === null ? null : JSON.stringify([request.valuations, [...request.priceAssets].sort(), request.bars === true]);
  useEffect(() => {
    if (key === null) return;
    const [valuations, priceAssets, bars] = JSON.parse(key) as [boolean, string[], boolean];
    let stream: { close(): void } | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let silence: ReturnType<typeof setTimeout> | null = null;
    let wait = firstRetryMs;
    let lost = false;
    let ended = false;
    const reopen = () => {
      if (timer !== null) return;
      stream?.close();
      timer = setTimeout(() => {
        timer = null;
        open();
      }, wait);
      wait = Math.min(wait * 2, LONGEST_RETRY_MS);
    };
    const heard = () => {
      if (silence !== null) clearTimeout(silence);
      silence = setTimeout(() => {
        lost = true;
        setConnection('lost');
        reopen();
      }, silentMs);
    };
    const open = () => {
      stream = client.streamUpdates(
        { valuations, priceAssets, ...(bars ? { bars } : {}) },
        {
          onValuation: (frame) => latest.current.onValuation?.(frame),
          onPrice: (frame) => latest.current.onPrice?.(frame),
          onBar: (change) => latest.current.onBar?.(change),
          onHeartbeat: () => {
            if (!ended && !lost) heard();
          },
          onOpen: () => {
            if (ended) return;
            heard();
            latest.current.onOpen?.();
            setConnection('live');
            if (lost) setReconnects((n) => n + 1);
            lost = false;
            wait = firstRetryMs;
          },
          onLost: (retrying) => {
            if (ended) return;
            lost = true;
            setConnection('lost');
            if (silence !== null) clearTimeout(silence);
            if (!retrying) reopen();
          },
        },
      );
    };
    open();
    return () => {
      ended = true;
      if (timer !== null) clearTimeout(timer);
      if (silence !== null) clearTimeout(silence);
      stream?.close();
    };
  }, [client, key, firstRetryMs, silentMs]);

  return { connection, reconnects };
}
