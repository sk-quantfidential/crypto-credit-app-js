/** Port to the BFF for the Market Prices panel (TSE app_asset_prices_bff_spec.md v0.2.0) and the app stream (E3). */

import type {
  CatalogueAsset,
  MarketPrices,
  PanelList,
  PriceSeries,
  PriceSeriesQuery,
  SavedPanelList,
  UpdateHandlers,
  UpdateRequest,
} from '@/application/dtos/marketPrices';

export interface UpdateStream {
  close(): void;
}

export interface IMarketPricesClient {
  /** GET /market-prices (GetMarketPrices). */
  getMarketPrices(signal?: AbortSignal): Promise<MarketPrices>;
  /** GET /market-prices/catalogue (GetAssetCatalogue): active assets. */
  getAssetCatalogue(signal?: AbortSignal): Promise<readonly CatalogueAsset[]>;
  /** GET /market-prices/{symbol}/series (GetAssetPriceSeries). */
  getAssetPriceSeries(query: PriceSeriesQuery, signal?: AbortSignal): Promise<PriceSeries>;
  /** GET /preferences/market_prices_panel (GetPreference). */
  getPanelList(signal?: AbortSignal): Promise<SavedPanelList>;
  /** PUT /preferences/market_prices_panel (SavePreference). A list that is not the current one answers CONFLICT. */
  savePanelList(csrfToken: string, expectedRevision: number, value: PanelList): Promise<SavedPanelList>;
  /** GET /stream/updates (StreamScreenUpdates). One per page. */
  streamUpdates(request: UpdateRequest, handlers: UpdateHandlers): UpdateStream;
}
