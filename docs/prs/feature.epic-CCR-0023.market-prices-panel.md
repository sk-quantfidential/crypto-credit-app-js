# feature.epic-CCR-0023.market-prices-panel

## Summary

**What**: The Market Prices panel on Portfolio Overview: the user's own asset list with live prices.

**Why**: Kingo asked for real market data in the app and approved this layout on 2026-12-28.

**Impact**: Users see live prices for the assets behind their loans and any others they choose. The list and columns are saved
on the server. Double-click, Enter or "Open chart" goes to the asset's page, which says "not built yet" until the asset chart
is merged.

## Epic/Milestone Reference

**Epic**: epic-CCR-0023, real market data, build step 3
**Specs**: trading-system-ecosystem-specs `app_asset_prices_screen_spec.md` v0.2.0, `app_asset_prices_bff_spec.md` v0.2.0

## Type of Change

- [x] New feature

## Files Changed

- `MarketPricesPanel.tsx`: the panel. `usePanelList.ts` saves changes one after another, undoes one that
  fails with a message, and makes a change that arrives during a read to the list that read brings.
- `application/screens/marketPrices.ts`: ordering, sorting, number formats, and laying a live price over the last read.
- `useScreenUpdates.ts`: the page's one live stream (E3) for loan valuations and prices. It reconnects, also after an error
  answer, and the panel then reads again. It replaces `streamCollateralValuations`.
- `PortfolioSecurednessScreen.tsx`: hosts the panel between the summary and the loans.
- `screenRegister.ts`: Screen I has a route and a role and no navigation button.
- `infrastructure/bff/json.ts`, `marketPrices.ts`: readers for the new contracts.

## Quality Assurance

- `npm run type-check`: clean. `npm run lint`: 0 errors. `npm test`: 256 tests pass. `npm run build`: succeeds.
- Tests cover SC-AP-01 to 04, 06, 09 to 12, 14 and 15, and the reconnect of SC-AP-13.
- Production build in Chromium against the BFF and the Pricing Oracle, on generated prices and on live Coinbase and OKX
  prices: edit, reorder, reload, two windows, narrow screen, oracle frozen and back, BFF killed. Run
  again on live prices after the fixes from the separate review. The identity provider and the
  loans were stand-ins.

## Security Considerations

No price, list or token is kept in the browser. Saving sends the CSRF token. The app holds no threshold: "past Maintenance" is
counted by the BFF.

## Dependencies

None added.

## Rollback Plan

Revert the squash commit. Saved lists stay on the server and do no harm.

## Reviewer Notes

- Merge after the specs and the crypto-credit-api-py change of the same name.
- The prototype showed a fall under 10% in orange. It is left out, because 10% is not a policy value.
- The clearer digits are a separate change for the whole app (`feature.epic-CCR-0023.clear-digits`).
