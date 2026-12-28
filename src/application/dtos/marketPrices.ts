/**
 * Market Prices panel, asset list and asset chart (TSE app_asset_prices_bff_spec.md v0.2.0, app_user_preferences_bff_spec.md v0.1.0
 * and the app stream E3 of market_data_delivery_paths.md).
 *
 * Prices, volumes and amounts arrive as decimal strings and stay strings; percentages arrive as numbers.
 */

import type { DecimalString } from '@/domain/value-objects/Decimal';
import type { CollateralValuation } from './screens';

/** Every column the panel can show, in the order it shows them. */
export const PANEL_COLUMNS = [
  'PRICE',
  'CHANGE_24H',
  'PRICE_AGE',
  'LOANS',
  'MIN_FALL_TO_MARGIN_CALL',
  'RANGE_24H',
  'VOLUME_24H',
  'SOURCE',
  'LAST_TRADE',
  'COLLATERAL_VALUE',
] as const;

export type PanelColumn = (typeof PANEL_COLUMNS)[number];

/** Columns that need `risk.portfolio.read`. */
export const LOAN_COLUMNS: readonly PanelColumn[] = ['LOANS', 'MIN_FALL_TO_MARGIN_CALL', 'COLLATERAL_VALUE'];

/** Contract 5: at most this many assets on a saved list. */
export const MAX_CHOSEN_ASSETS = 50;

export type CollateralStatus = 'ACCEPTED' | 'MONITOR_ONLY';
export type LoanDataStatus = 'AVAILABLE' | 'NOT_PERMITTED' | 'UNAVAILABLE';

export interface MarketPriceRow {
  readonly symbol: string;
  readonly name: string;
  readonly collateralStatus: CollateralStatus;
  readonly available: boolean;
  readonly removable: boolean;
  readonly inclusion: 'LOAN_COLLATERAL' | 'CHOSEN' | 'DEFAULT' | null;
  readonly price: DecimalString | null;
  readonly priceDecimals: number;
  readonly priceEventTime: string | null;
  readonly stale: boolean;
  readonly divergent: boolean;
  readonly source: string | null;
  readonly lastTradePrice: DecimalString | null;
  readonly change24hPct: number | null;
  readonly close24hAgo: DecimalString | null;
  readonly low24h: DecimalString | null;
  readonly high24h: DecimalString | null;
  readonly volume24h: DecimalString | null;
  readonly loanCount: number | null;
  readonly otherPolicyLoanCount: number | null;
  readonly collateralValue: DecimalString | null;
  readonly minFallToMarginCallPct: number | null;
  readonly pastMaintenanceLoanCount: number | null;
  readonly loanFiguresStale: boolean | null;
}

export interface MarketPrices {
  readonly timestamp: string;
  readonly listRevision: number;
  readonly columns: readonly PanelColumn[];
  readonly loanDataStatus: LoanDataStatus;
  readonly assets: readonly MarketPriceRow[];
}

export type BarInterval = '1h' | '4h' | '1d' | '1w';

export interface CatalogueAsset {
  readonly symbol: string;
  readonly name: string;
  readonly collateralStatus: CollateralStatus;
  readonly priceDecimals: number;
  /** What the asset has history for. */
  readonly intervals: readonly BarInterval[];
  readonly providers: readonly string[];
  readonly policies: readonly string[];
}

/** Whose bars a series holds: those a price policy chose, or one provider's own. */
export interface SeriesSource {
  readonly kind: 'policy' | 'provider';
  readonly name: string;
}

export interface PriceSeriesQuery {
  readonly symbol: string;
  readonly interval: BarInterval;
  readonly source: SeriesSource;
  /** ISO 8601, UTC: from inclusive, to exclusive; at most MAX_BARS_PER_READ bars. */
  readonly from: string;
  readonly to: string;
  readonly includeForming: boolean;
}

export const MAX_BARS_PER_READ = 2_000;

/** One bar as the Pricing Oracle sent it (H1 Candle). Prices are null for a gap. */
export interface PriceBar {
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly open: DecimalString | null;
  readonly high: DecimalString | null;
  readonly low: DecimalString | null;
  readonly close: DecimalString | null;
  readonly volume: DecimalString | null;
  readonly source: string | null;
  readonly version: number;
  /** False only for the bar in progress. */
  readonly closed: boolean;
  readonly backfilled: boolean;
  readonly corrected: boolean;
  readonly incomplete: boolean;
  readonly calculated: boolean;
}

export interface PriceSeries {
  readonly bars: readonly PriceBar[];
  /** End of the last closed bar with a market price in the range that was read. */
  readonly latestEventTime: string | null;
  readonly stale: boolean;
  /** LOADING: the oracle is still reading history; the bars are what it has so far. */
  readonly historyStatus: 'READY' | 'LOADING';
  /** Where the series can begin; null until the provider has said. */
  readonly firstAvailable: string | null;
}

/** One `bar` event of the app stream (E3): bars of a policy's series changed. It carries no prices. */
export interface BarChange {
  readonly asset: string;
  readonly policy: string;
  readonly interval: string;
  readonly periodStart: string;
  readonly periodEnd: string;
}

/** The value of the preference `market_prices_panel`. */
export interface PanelList {
  readonly assets: readonly string[];
  readonly columns: readonly PanelColumn[];
}

export interface SavedPanelList {
  readonly revision: number;
  /** Null when the user has saved nothing. */
  readonly value: PanelList | null;
}

/** One `price` event of the app stream (E3): the `house` price. */
export interface PriceFrame {
  readonly asset: string;
  readonly price: DecimalString;
  readonly lastTradePrice: DecimalString | null;
  readonly source: string;
  readonly eventTime: string;
  readonly stale: boolean;
  readonly divergent: boolean;
}

export interface UpdateHandlers {
  onValuation?(frame: CollateralValuation): void;
  onPrice?(frame: PriceFrame): void;
  onBar?(change: BarChange): void;
  /** Sent regularly, so that silence means the stream is dead. */
  onHeartbeat?(): void;
  /** Connected, at first or again. */
  onOpen?(): void;
  /** Not connected. `retrying` is false when the browser has given up and the caller must open a new stream. */
  onLost?(retrying: boolean): void;
}

export interface UpdateRequest {
  readonly valuations: boolean;
  /** Assets whose prices to send; none leaves the prices out. */
  readonly priceAssets: readonly string[];
  /** Also say when bars of these assets change. */
  readonly bars?: boolean;
}
