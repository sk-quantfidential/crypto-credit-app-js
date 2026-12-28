# feature.epic-CCR-0023.asset-chart

## Summary

**What**: The asset chart at `/market-prices/{symbol}`: one asset's live price, its price history as candles, and the loans
that hold it.

**Why**: Second half of Screen I, after the Market Prices panel. The panel's "Open chart" pointed to a "not built yet" page.

**Impact**: Users can check a price against its history, see which provider each bar came from, and see where a price was
calculated because no provider had one.

## Epic/Milestone Reference

**Epic**: epic-CCR-0023, real market data, build step 3
**Specs**: trading-system-ecosystem-specs `app_asset_prices_screen_spec.md` v0.2.0, `app_asset_prices_bff_spec.md` v0.2.0,
`market_data_delivery_paths.md` v0.5.3

## Type of Change

- [x] New feature

## Approval of the Layout

Kingo approved "the market prices panel" on 2026-12-28. The chart is on the same prototype page, and this change **reads that
approval as covering it**. Kingo has **not yet seen calculated bars** as drawn here: a hatched band with a dashed grey line,
where the prototype had a "No price" gap.

## Files Changed

- `application/screens/assetChart.ts`: intervals, ranges, the view in the page address, and the block of bars read so far.
- `useAssetSeries.ts`: reads only what the chart's window lacks, one request at a time, and follows `bar` events.
- `CandleChart.tsx`: the drawing, in our own SVG. `PriceSeriesPanel.tsx`: controls, bar details, legend and table.
- `AssetChartScreen.tsx`: the page, its one stream and the live price. `AssetLoans.tsx`: loans on this asset.
- `FetchBffClient.ts`, `marketPrices.ts`: the price series, the `bars` topic, and `price_policy` on loan rows.
- `useScreenUpdates.ts`: a stream without a heartbeat for 45 seconds counts as lost (delivery paths E2). This also serves
  Portfolio Overview.
- `ScreenNavigation.tsx`: Portfolio Overview stays marked while a chart opened from it is shown.

## Quality Assurance

- `npm run type-check`: clean. `npm run lint`: 0 errors. `npm test`: 388 tests pass. `npm run build`: succeeds.
- Tests cover SC-AP-04 to 08 and 12 to 15, the page that SC-AP-02 opens, Change Chart View, and the moment a period ends.
- Production build in Chromium against the BFF and the Pricing Oracle on live Coinbase and OKX prices: daily and hourly
  bars, one provider's series, dragging to history the oracle had not read yet, XRP's calculated stretch of 2021, table,
  a real hour turning, narrow screen, unknown asset, and back and forward. The identity provider and the loans were stand-ins.

## Security Considerations

Nothing is kept in the browser; the page address holds only the view. The app holds no threshold. Loans are asked for only
with `risk.portfolio.read`, and the BFF checks the role itself.

## Dependencies

None added.

## Rollback Plan

Revert the squash commit. The panel's links then lead to the "not built yet" page again.

## Reviewer Notes

- `4h` and `1w` bars are shown but cannot be chosen, because the oracle does not offer them yet. "All" needs `1w`.
- "Margin trigger price" is shown but off until its calculation exists (spec S3).
- An asset that is not on the user's list shows its live price without a 24-hour change, because the BFF gives that figure
  only for listed assets.
- Loans that hold an asset which is not accepted collateral are counted but not listed: the BFF's filter takes accepted assets
  only.
- If the oracle answers a first history read without the bar the arrow key stepped to, further presses can move the chart
  ahead of the cursor. No wrong value is shown.
