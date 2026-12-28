/** A controllable IMarketPricesClient: a small BFF in memory, with its stream in the test's hands. */

import type {
  CatalogueAsset,
  MarketPriceRow,
  MarketPrices,
  PanelList,
  PriceFrame,
  UpdateHandlers,
  UpdateRequest,
} from '@/application/dtos/marketPrices';
import type { CollateralValuation } from '@/application/dtos/screens';
import { BffError } from '@/application/ports/IBffClient';
import type { IMarketPricesClient } from '@/application/ports/IMarketPricesClient';

export const AT = '2026-12-14T09:00:00Z';

export function priceRow(symbol: string, changes: Partial<MarketPriceRow> = {}): MarketPriceRow {
  const collateral = ['BTC', 'ETH', 'SOL'].includes(symbol);
  return {
    symbol,
    name: { BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana', XRP: 'XRP', COMP: 'Compound' }[symbol] ?? symbol,
    collateralStatus: collateral ? 'ACCEPTED' : 'MONITOR_ONLY',
    available: true,
    removable: !collateral,
    inclusion: collateral ? 'LOAN_COLLATERAL' : 'CHOSEN',
    price: '100.00',
    priceDecimals: 2,
    priceEventTime: AT,
    stale: false,
    divergent: false,
    source: 'coinbase',
    lastTradePrice: '100.00',
    change24hPct: 1.24,
    close24hAgo: '98.78',
    low24h: '95.00',
    high24h: '105.00',
    volume24h: '18200',
    loanCount: collateral ? 2 : 0,
    otherPolicyLoanCount: 0,
    collateralValue: collateral ? '19500000.00' : '0.00',
    minFallToMarginCallPct: collateral ? 15.04 : null,
    pastMaintenanceLoanCount: 0,
    loanFiguresStale: false,
    ...changes,
  };
}

const NAMES: Readonly<Record<string, string>> = { XRP: 'XRP', COMP: 'Compound', ZEC: 'Zcash' };

export interface FakeMarketPrices extends IMarketPricesClient {
  /** What the BFF holds. The rows it answers with follow from it, as the real one's do. */
  book: { rows: Record<string, MarketPriceRow>; collateral: string[]; saved: PanelList | null; revision: number; answer: Partial<MarketPrices> };
  fail: { prices?: Error; list?: Error; save?: Error; catalogue?: Error };
  /** Set to hold answers back; called for each request of that kind. */
  hold: { list?: () => Promise<void>; save?: () => Promise<void> };
  priceReads: number;
  listReads: number;
  saves: { csrfToken: string; expectedRevision: number; value: PanelList }[];
  streams: { request: UpdateRequest; handlers: UpdateHandlers; closed: boolean }[];
  /** Sends on the open stream. */
  emit(frame: CollateralValuation): void;
  emitPrice(frame: Partial<PriceFrame> & { asset: string }): void;
}

export function fakeMarketPrices(): FakeMarketPrices {
  const rows = Object.fromEntries(['BTC', 'ETH', 'SOL', 'XRP', 'COMP', 'ZEC'].map((s) => [s, priceRow(s)]));
  const book: FakeMarketPrices['book'] = {
    rows,
    collateral: ['BTC', 'ETH', 'SOL'],
    saved: { assets: ['XRP'], columns: ['PRICE', 'CHANGE_24H', 'PRICE_AGE', 'LOANS', 'MIN_FALL_TO_MARGIN_CALL'] },
    revision: 1,
    answer: {},
  };
  const fail: FakeMarketPrices['fail'] = {};
  const hold: FakeMarketPrices['hold'] = {};
  const saves: FakeMarketPrices['saves'] = [];
  const streams: FakeMarketPrices['streams'] = [];
  const last = () => streams.filter((s) => !s.closed).at(-1);
  const fake = {
    book,
    fail,
    hold,
    listReads: 0,
    saves,
    streams,
    priceReads: 0,
    async getMarketPrices() {
      fake.priceReads += 1;
      if (fail.prices) throw fail.prices;
      const chosen = book.saved?.assets ?? ['BTC', 'ETH', 'SOL', 'XRP'];
      const symbols = [...chosen, ...book.collateral.filter((s) => !chosen.includes(s))];
      return {
        timestamp: AT,
        listRevision: book.revision,
        columns: book.saved?.columns ?? ['PRICE', 'CHANGE_24H', 'PRICE_AGE', 'LOANS', 'MIN_FALL_TO_MARGIN_CALL'],
        loanDataStatus: 'AVAILABLE' as const,
        assets: symbols.map((s) => book.rows[s]),
        ...book.answer,
      };
    },
    async getAssetCatalogue(): Promise<readonly CatalogueAsset[]> {
      if (fail.catalogue) throw fail.catalogue;
      return Object.keys(book.rows).map((symbol) => ({ symbol, name: NAMES[symbol] ?? symbol, collateralStatus: 'MONITOR_ONLY' as const }));
    },
    async getPanelList() {
      fake.listReads += 1;
      const answer = { revision: book.revision, value: book.saved };
      const error = fail.list;
      await hold.list?.();
      if (error) throw error;
      return answer;
    },
    async savePanelList(csrfToken: string, expectedRevision: number, value: PanelList) {
      saves.push({ csrfToken, expectedRevision, value });
      await hold.save?.();
      if (fail.save) throw fail.save;
      if (expectedRevision !== book.revision) throw new BffError(409, 'CONFLICT', 'The value has changed', 'c-1', false);
      book.saved = value;
      book.revision += 1;
      return { revision: book.revision, value };
    },
    streamUpdates(request: UpdateRequest, handlers: UpdateHandlers) {
      const stream = { request, handlers, closed: false };
      streams.push(stream);
      return { close: () => void (stream.closed = true) };
    },
    emit: (frame: CollateralValuation) => last()?.handlers.onValuation?.(frame),
    emitPrice: (frame: Partial<PriceFrame> & { asset: string }) =>
      last()?.handlers.onPrice?.({
        price: '100.00', lastTradePrice: null, source: 'coinbase', eventTime: AT, stale: false, divergent: false, ...frame,
      }),
  };
  return fake;
}
