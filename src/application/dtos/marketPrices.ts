/**
 * Market Prices panel and asset list (TSE app_asset_prices_bff_spec.md v0.2.0, app_user_preferences_bff_spec.md v0.1.0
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

export interface CatalogueAsset {
  readonly symbol: string;
  readonly name: string;
  readonly collateralStatus: CollateralStatus;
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
  /** Connected, at first or again. */
  onOpen?(): void;
  /** Not connected. `retrying` is false when the browser has given up and the caller must open a new stream. */
  onLost?(retrying: boolean): void;
}

export interface UpdateRequest {
  readonly valuations: boolean;
  /** Assets whose prices to send; none leaves the prices out. */
  readonly priceAssets: readonly string[];
}
