/** Wire shapes of the Market Prices contracts, read into the app's own (TSE app_asset_prices_bff_spec.md v0.2.0). */

import {
  PANEL_COLUMNS,
  type CatalogueAsset,
  type CollateralStatus,
  type LoanDataStatus,
  type MarketPriceRow,
  type MarketPrices,
  type PanelColumn,
  type PriceFrame,
  type SavedPanelList,
} from '@/application/dtos/marketPrices';
import { list, num, numOrNull, obj, str, strOrNull, strs, type Json } from './json';

function columns(value: unknown): PanelColumn[] {
  return strs(value).filter((c): c is PanelColumn => (PANEL_COLUMNS as readonly string[]).includes(c));
}

function collateralStatus(value: unknown): CollateralStatus {
  return value === 'ACCEPTED' ? 'ACCEPTED' : 'MONITOR_ONLY';
}

function row(r: Json): MarketPriceRow {
  return {
    symbol: str(r.symbol),
    name: str(r.name),
    collateralStatus: collateralStatus(r.collateral_status),
    available: r.available === true,
    removable: r.removable === true,
    inclusion: strOrNull(r.inclusion) as MarketPriceRow['inclusion'],
    price: strOrNull(r.price),
    priceDecimals: num(r.price_decimals),
    priceEventTime: strOrNull(r.price_event_time),
    stale: r.stale === true,
    divergent: r.divergent === true,
    source: strOrNull(r.source),
    lastTradePrice: strOrNull(r.last_trade_price),
    change24hPct: numOrNull(r.change_24h_pct),
    close24hAgo: strOrNull(r.close_24h_ago),
    low24h: strOrNull(r.low_24h),
    high24h: strOrNull(r.high_24h),
    volume24h: strOrNull(r.volume_24h),
    loanCount: numOrNull(r.loan_count),
    otherPolicyLoanCount: numOrNull(r.other_policy_loan_count),
    collateralValue: strOrNull(r.collateral_value),
    minFallToMarginCallPct: numOrNull(r.min_fall_to_margin_call_pct),
    pastMaintenanceLoanCount: numOrNull(r.past_maintenance_loan_count),
    loanFiguresStale: typeof r.loan_figures_stale === 'boolean' ? r.loan_figures_stale : null,
  };
}

export function parseMarketPrices(raw: Json): MarketPrices {
  return {
    timestamp: str(raw.timestamp),
    listRevision: num(raw.list_revision),
    columns: columns(raw.columns),
    loanDataStatus: str(raw.loan_data_status) as LoanDataStatus,
    assets: list(raw.assets).map(row),
  };
}

export function parseCatalogue(raw: Json): CatalogueAsset[] {
  return list(raw.assets).map((a) => ({
    symbol: str(a.symbol),
    name: str(a.name),
    collateralStatus: collateralStatus(a.collateral_status),
  }));
}

export function parsePanelList(raw: Json): SavedPanelList {
  const value = raw.value === null || raw.value === undefined ? null : obj(raw.value);
  return {
    revision: num(raw.revision),
    value: value && { assets: strs(value.assets), columns: columns(value.columns) },
  };
}

export function parsePriceFrame(raw: Json): PriceFrame {
  return {
    asset: str(raw.asset),
    price: str(raw.price),
    lastTradePrice: strOrNull(raw.last_trade_price),
    source: str(raw.source),
    eventTime: str(raw.event_time),
    stale: raw.stale === true,
    divergent: raw.divergent === true,
  };
}
