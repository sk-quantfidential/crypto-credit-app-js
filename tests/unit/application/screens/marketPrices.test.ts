/** Market Prices panel rules (TSE app_asset_prices_screen_spec.md v0.2.0, S3, S5, S7). */

import { describe, expect, it } from '@jest/globals';
import type { PanelList, PriceFrame } from '@/application/dtos/marketPrices';
import {
  displayOrder,
  formatAssetPrice,
  formatPriceAge,
  formatShort,
  formatSignedPct,
  moveAsset,
  nextSort,
  offeredColumns,
  sortRows,
  sourceName,
  toggleColumn,
  withLivePrice,
} from '@/application/screens/marketPrices';
import { AT, priceRow } from '../../presentation/components/screens/fakeMarketPricesClient';

const frame = (changes: Partial<PriceFrame> = {}): PriceFrame => ({
  asset: 'BTC', price: '103.50', lastTradePrice: null, source: 'okx', eventTime: '2026-12-14T09:00:01Z', stale: false, divergent: false, ...changes,
});

describe('numbers (S7 Numeric Precision)', () => {
  it('shows a price at the asset\'s own precision', () => {
    expect(formatAssetPrice('95123.4500', 2)).toBe('95,123.45');
    expect(formatAssetPrice('0.1234', 4)).toBe('0.1234');
    expect(formatAssetPrice('3', 2)).toBe('3.00');
    expect(formatAssetPrice(null, 2)).toBe('\u2014');
  });

  it('shortens volumes, also at the edge of a unit', () => {
    expect(['1234567', '18200', '999960', '912.44', '0', '2500000000'].map(formatShort)).toEqual(['1.2M', '18.2K', '1.0M', '912.4', '0', '2.5B']);
    expect(formatShort('123456789')).toBe('123.5M');
  });

  it('signs a change and never shows a signed zero', () => {
    expect([1.236, -0.794, 0, -0.001].map(formatSignedPct)).toEqual(['+1.24%', '-0.79%', '0.00%', '0.00%']);
  });

  it('writes an age in seconds, minutes and hours', () => {
    expect([0, 89.9, 94, 3599, 11520].map(formatPriceAge)).toEqual(['0 s', '89 s', '1 min 34 s', '59 min 59 s', '3 h 12 min']);
  });

  it('names providers', () => {
    expect([sourceName('deribit'), sourceName('kraken'), sourceName(null)]).toEqual(['Deribit index', 'kraken', '\u2014']);
  });
});

describe('live prices (SC-AP-04)', () => {
  it('moves the price, change and range, and never the loan figures', () => {
    const row = priceRow('BTC', { close24hAgo: '100.00', high24h: '103.00' });
    const live = withLivePrice(row, frame());
    expect(live).toMatchObject({ price: '103.50', source: 'okx', change24hPct: 3.5, low24h: '95.00', high24h: '103.50' });
    expect([live.minFallToMarginCallPct, live.collateralValue]).toEqual([row.minFallToMarginCallPct, row.collateralValue]);
  });

  it('keeps the read price when the event is older, and has no change without a close', () => {
    const row = priceRow('BTC', { close24hAgo: null, change24hPct: null });
    expect(withLivePrice(row, frame({ eventTime: '2026-12-14T08:59:59Z' }))).toBe(row);
    expect(withLivePrice(row, frame()).change24hPct).toBeNull();
    expect(withLivePrice(row, undefined)).toBe(row);
  });

  it('is stale once either report of the same price says so, and shows a first price', () => {
    expect(withLivePrice(priceRow('BTC', { stale: true }), frame({ eventTime: AT })).stale).toBe(true);
    expect(withLivePrice(priceRow('BTC'), frame({ eventTime: AT, stale: true })).stale).toBe(true);
    expect(withLivePrice(priceRow('BTC', { stale: true }), frame()).stale).toBe(false);
    expect(withLivePrice(priceRow('BTC', { price: null, priceEventTime: null, stale: true }), frame()).price).toBe('103.50');
  });

  it('gives no price to an asset that is no longer available', () => {
    const gone = priceRow('BTC', { available: false, price: null });
    expect(withLivePrice(gone, frame())).toBe(gone);
  });
});

describe('the list', () => {
  const rows = ['XRP', 'BTC', 'ETH'].map((s) => priceRow(s));
  const list = (...assets: string[]): PanelList => ({ assets, columns: ['PRICE'] });

  it('adds loan collateral after the user\'s own assets (SC-AP-01)', () => {
    expect(displayOrder(rows, list('XRP'))).toEqual(['XRP', 'BTC', 'ETH']);
    expect(displayOrder(rows, list('ETH', 'ZEC', 'XRP'))).toEqual(['ETH', 'ZEC', 'XRP', 'BTC']);
    expect(displayOrder(rows, null)).toEqual(['XRP', 'BTC', 'ETH']);
  });

  it('saves loan collateral only when its place needs saving', () => {
    // BTC above XRP: BTC has to be on the list, ETH is still at the end by itself.
    expect(moveAsset(rows, list('XRP'), 'BTC', -1).assets).toEqual(['BTC', 'XRP']);
    // ETH above BTC: neither is where the BFF would put it.
    expect(moveAsset(rows, list('XRP'), 'ETH', -1).assets).toEqual(['XRP', 'ETH']);
    expect(displayOrder(rows, moveAsset(rows, list('XRP'), 'ETH', -1))).toEqual(['XRP', 'ETH', 'BTC']);
  });

  it('changes nothing at either end', () => {
    const own = list('XRP');
    expect(moveAsset(rows, own, 'XRP', -1)).toBe(own);
    expect(moveAsset(rows, own, 'ETH', 1)).toBe(own);
  });

  it('every move shows what the user asked for', () => {
    const five = ['COMP', 'XRP', 'BTC', 'ETH', 'SOL'].map((s) => priceRow(s));
    let own = list('COMP', 'XRP');
    let shown = displayOrder(five, own);
    for (const [symbol, step] of [['SOL', -1], ['SOL', -1], ['BTC', 1], ['COMP', 1], ['SOL', 1], ['ETH', -1], ['XRP', 1]] as const) {
      const at = shown.indexOf(symbol);
      const wanted = [...shown];
      if (at + step >= 0 && at + step < wanted.length) [wanted[at], wanted[at + step]] = [wanted[at + step], wanted[at]];
      own = moveAsset(five, own, symbol, step);
      shown = displayOrder(five, own);
      expect(shown).toEqual(wanted);
    }
  });

  it('keeps Price and the panel\'s column order', () => {
    const own: PanelList = { assets: [], columns: ['PRICE', 'SOURCE'] };
    expect(toggleColumn(own, 'LOANS').columns).toEqual(['PRICE', 'LOANS', 'SOURCE']);
    expect(toggleColumn(own, 'SOURCE').columns).toEqual(['PRICE']);
    expect(toggleColumn(own, 'PRICE')).toBe(own);
  });

  it('offers no loan column without the loan role (SC-AP-14)', () => {
    expect(offeredColumns('NOT_PERMITTED')).not.toEqual(expect.arrayContaining(['LOANS']));
    expect(offeredColumns('NOT_PERMITTED')).toHaveLength(7);
    expect(offeredColumns('UNAVAILABLE')).toHaveLength(10);
  });
});

describe('sorting', () => {
  it('orders prices as numbers, with missing figures last either way', () => {
    const rows = [priceRow('BTC', { price: '9.5' }), priceRow('ETH', { price: null }), priceRow('SOL', { price: '100' })];
    expect(sortRows(rows, { column: 'PRICE', descending: true }).map((r) => r.symbol)).toEqual(['SOL', 'BTC', 'ETH']);
    expect(sortRows(rows, { column: 'PRICE', descending: false }).map((r) => r.symbol)).toEqual(['BTC', 'SOL', 'ETH']);
    expect(sortRows(rows, null)).toEqual(rows);
  });

  it('starts with the smallest fall to margin call', () => {
    expect(nextSort(null, 'MIN_FALL_TO_MARGIN_CALL')).toEqual({ column: 'MIN_FALL_TO_MARGIN_CALL', descending: false });
    expect(nextSort(nextSort(null, 'PRICE'), 'PRICE')).toEqual({ column: 'PRICE', descending: false });
  });
});
