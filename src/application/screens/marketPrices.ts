/**
 * Market Prices panel rules (TSE app_asset_prices_screen_spec.md v0.2.0, S3, S5 and S7). Pure functions: no React, no
 * I/O. Prices are formatted from their decimal strings and never pass through a float.
 */

import {
  LOAN_COLUMNS,
  PANEL_COLUMNS,
  type LoanDataStatus,
  type MarketPriceRow,
  type MarketPrices,
  type PanelColumn,
  type PanelList,
  type PriceFrame,
} from '@/application/dtos/marketPrices';
import { Decimal, isDecimalString } from '@/domain/value-objects/Decimal';
import { NO_VALUE } from './presentation';

export const COLUMN_LABEL: Readonly<Record<PanelColumn, string>> = {
  PRICE: 'Price',
  CHANGE_24H: '24h change',
  PRICE_AGE: 'Price age',
  LOANS: 'Loans',
  MIN_FALL_TO_MARGIN_CALL: 'Fall to margin call',
  RANGE_24H: '24h range',
  VOLUME_24H: '24h volume',
  SOURCE: 'Source',
  LAST_TRADE: 'Last trade',
  COLLATERAL_VALUE: 'Collateral value',
};

const SOURCE_NAME: Readonly<Record<string, string>> = {
  coinbase: 'Coinbase',
  deribit: 'Deribit index',
  okx: 'OKX',
  synthetic: 'Synthetic',
};

/** "deribit" -> "Deribit index"; an unknown provider shows as sent. */
export function sourceName(source: string | null): string {
  return source === null ? NO_VALUE : (SOURCE_NAME[source] ?? source);
}

function grouped(value: Decimal): string {
  const [whole, fraction] = value.toString().split('.');
  const text = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction === undefined ? text : `${text}.${fraction}`;
}

/** A price at the asset's own precision, without a currency sign: "95,123.45", "0.1234". */
export function formatAssetPrice(value: string | null, decimals: number): string {
  if (value === null || !isDecimalString(value)) return NO_VALUE;
  return grouped(Decimal.parse(value).rescale(decimals));
}

/** Every digit that was sent, grouped; for a shortened figure's full value. */
export function formatFull(value: string | null): string {
  return value === null || !isDecimalString(value) ? NO_VALUE : grouped(Decimal.parse(value));
}

/** "1.2M", "18.2K", "912.4" (S7 Numeric Precision). */
export function formatShort(value: string | null): string {
  if (value === null || !isDecimalString(value)) return NO_VALUE;
  const amount = Decimal.parse(value);
  for (const [zeros, suffix] of [[9, 'B'], [6, 'M'], [3, 'K']] as const) {
    const short = amount.divide(Decimal.parse(`1${'0'.repeat(zeros)}`), 1);
    // Tested after rounding, so 999,960 is 1.0M and not 1,000.0K.
    if (!/^-?0\./.test(short.toString())) return `${grouped(short)}${suffix}`;
  }
  return grouped(amount.rescale(Math.min(amount.scale, 1)));
}

/** "+1.24%", "-0.79%", "0.00%". */
export function formatSignedPct(value: number): string {
  const text = value.toFixed(2);
  if (Number(text) === 0) return '0.00%';
  return `${value > 0 ? '+' : ''}${text}%`;
}

/** "34 s", "2 min 5 s", "3 h 12 min". */
export function formatPriceAge(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  if (whole < 90) return `${whole} s`;
  if (whole < 3600) return `${Math.floor(whole / 60)} min ${whole % 60} s`;
  return `${Math.floor(whole / 3600)} h ${Math.floor((whole % 3600) / 60)} min`;
}

/**
 * The row with the newest price the page has: from the last read, or from the stream when that one is newer. The 24-hour
 * figures follow it, measured against the same close the BFF used (SC-AP-04). Loan figures never change here: they come
 * only from the BFF.
 */
export function withLivePrice(row: MarketPriceRow, frame: PriceFrame | undefined): MarketPriceRow {
  if (frame === undefined || !row.available || !isDecimalString(frame.price)) return row;
  const read = row.priceEventTime === null ? Number.NEGATIVE_INFINITY : Date.parse(row.priceEventTime);
  const sent = Date.parse(frame.eventTime);
  if (!(sent >= read)) return row;
  const price = Decimal.parse(frame.price);
  const close = row.close24hAgo !== null && isDecimalString(row.close24hAgo) ? Decimal.parse(row.close24hAgo) : null;
  const beyond = (edge: string | null, sign: -1 | 1) =>
    edge !== null && isDecimalString(edge) && price.compare(Decimal.parse(edge)) === sign ? frame.price : edge;
  return {
    ...row,
    price: frame.price,
    priceEventTime: frame.eventTime,
    source: frame.source,
    lastTradePrice: frame.lastTradePrice,
    divergent: frame.divergent,
    // One price, two reports: once either says it is stale, it is.
    stale: sent === read ? row.stale || frame.stale : frame.stale,
    change24hPct:
      close === null || close.isZero()
        ? null
        : price.subtract(close).multiply(Decimal.parse('100')).divide(close, 2).toNumber(),
    low24h: beyond(row.low24h, -1),
    high24h: beyond(row.high24h, 1),
  };
}

/** The columns this user may choose from: without the loan role, the loan columns are not offered. */
export function offeredColumns(status: LoanDataStatus): readonly PanelColumn[] {
  return status === 'NOT_PERMITTED' ? PANEL_COLUMNS.filter((c) => !LOAN_COLUMNS.includes(c)) : PANEL_COLUMNS;
}

// The user's list (S3 "Which assets are listed", S5) -------------------------------------------------------------------

/** Loan collateral that is no longer available: the BFF lists it by itself, and refuses it as a new entry on the list. */
function cannotBeSaved(rows: readonly MarketPriceRow[], symbol: string): boolean {
  return rows.some((r) => r.symbol === symbol && !r.available && !r.removable);
}

/** What the first change of a user who has saved nothing starts from: the list as shown (S3). */
export function startingList(prices: Pick<MarketPrices, 'assets' | 'columns'>): PanelList {
  const assets = prices.assets.map((r) => r.symbol).filter((s) => !cannotBeSaved(prices.assets, s));
  return { assets, columns: prices.columns };
}

/** The symbols in display order: the user's own list, then loan collateral that is not on it. */
export function displayOrder(rows: readonly MarketPriceRow[], list: PanelList | null): string[] {
  if (list === null) return rows.map((r) => r.symbol);
  const added = rows.filter((r) => !r.removable && !list.assets.includes(r.symbol)).map((r) => r.symbol);
  return [...list.assets, ...added];
}

/**
 * The list after moving one asset a place. Loan collateral that the user never placed stays off the saved list for as
 * long as the BFF's own order (at the end, as before) already puts it where the user sees it. Otherwise it would stay
 * on the list after its last loan closes, although the user never added it.
 */
export function moveAsset(rows: readonly MarketPriceRow[], list: PanelList, symbol: string, step: -1 | 1): PanelList {
  const before = displayOrder(rows, list);
  const from = before.indexOf(symbol);
  const to = from + step;
  if (from === -1 || to < 0 || to >= before.length) return list;
  const after = [...before];
  [after[from], after[to]] = [after[to], after[from]];
  let keep = after.length;
  while (
    keep > 0 &&
    !list.assets.includes(after[keep - 1]) &&
    (keep === after.length || before.indexOf(after[keep - 1]) < before.indexOf(after[keep]))
  ) {
    keep -= 1;
  }
  return { ...list, assets: after.slice(0, keep).filter((s) => list.assets.includes(s) || !cannotBeSaved(rows, s)) };
}

export function addAsset(list: PanelList, symbol: string): PanelList {
  return list.assets.includes(symbol) ? list : { ...list, assets: [...list.assets, symbol] };
}

export function removeAsset(list: PanelList, symbol: string): PanelList {
  return { ...list, assets: list.assets.filter((s) => s !== symbol) };
}

/** Shows or hides a column. Price always stays, and columns keep the panel's own order. */
export function toggleColumn(list: PanelList, column: PanelColumn): PanelList {
  if (column === 'PRICE') return list;
  const shown = list.columns.includes(column);
  return {
    ...list,
    columns: PANEL_COLUMNS.filter((c) => (c === column ? !shown : c === 'PRICE' || list.columns.includes(c))),
  };
}

// Sorting ------------------------------------------------------------------------------------------------------------

export type PanelSort = { readonly column: PanelColumn | 'ASSET'; readonly descending: boolean } | null;

function amount(value: string | null): number | null {
  // Approximate on purpose: used only to order rows.
  return value !== null && isDecimalString(value) ? Decimal.parse(value).toNumber() : null;
}

function sortValue(row: MarketPriceRow, column: PanelColumn | 'ASSET'): number | string | null {
  switch (column) {
    case 'ASSET':
      return row.symbol;
    case 'PRICE':
      return amount(row.price);
    case 'CHANGE_24H':
      return row.change24hPct;
    case 'PRICE_AGE':
      return row.priceEventTime === null ? null : -Date.parse(row.priceEventTime);
    case 'LOANS':
      return row.loanCount;
    case 'MIN_FALL_TO_MARGIN_CALL':
      return row.minFallToMarginCallPct;
    case 'RANGE_24H':
      return amount(row.low24h);
    case 'VOLUME_24H':
      return amount(row.volume24h);
    case 'SOURCE':
      return row.source === null ? null : sourceName(row.source);
    case 'LAST_TRADE':
      return amount(row.lastTradePrice);
    case 'COLLATERAL_VALUE':
      return amount(row.collateralValue);
  }
}

/** Rows without the figure go last either way. */
export function sortRows(rows: readonly MarketPriceRow[], sort: PanelSort): MarketPriceRow[] {
  if (sort === null) return [...rows];
  const sign = sort.descending ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = a.available ? sortValue(a, sort.column) : null;
    const y = b.available ? sortValue(b, sort.column) : null;
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return x === y ? 0 : (x < y ? -1 : 1) * sign;
  });
}

/** The first click on a column puts what needs attention first: the smallest fall, otherwise the largest figure. */
export function nextSort(current: PanelSort, column: PanelColumn | 'ASSET'): PanelSort {
  if (current?.column === column) return { column, descending: !current.descending };
  return { column, descending: !['ASSET', 'SOURCE', 'MIN_FALL_TO_MARGIN_CALL'].includes(column) };
}
