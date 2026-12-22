# PR: feat(epic-CCR-0023): build read-only Screens A and F on the BFF, with ticking spot prices

> Branch: `feature.epic-CCR-0023.screens-a-f` · Milestone: `screens-a-f` (app part)

## Summary

`/portfolio` (Screen A, Portfolio Securedness) and `/history` (Screen F, Drawdown & LTV History) replace their
placeholders. Both read only from the BFF (crypto-credit-api-py PR #4), built from TSE screen specs v0.3.0, BFF specs
v0.3.1 and `app_mvp_bff_endpoints.md` v0.2.0 §7 (TSE PR #16).

## Changes

- `application/dtos/screens.ts`: Screen A and F read models. Money, prices and quantities stay decimal strings.
- `application/ports/IBffClient.ts`, `infrastructure/bff/FetchBffClient.ts`: GetPortfolioSecuredness,
  GetConcentrationAnalysis, GetLtvTimeSeries, GetDrawdownAnalysis, with abort signals.
- **Fix:** the valuation stream listened on `onmessage`, but the BFF names its events (`valuation`, `heartbeat`), so
  no frame ever arrived. It now listens for `valuation` and maps frames to a typed `CollateralValuation`.
- `application/screens/presentation.ts`: S7 rules as pure functions. Money is formatted with exact half-even rounding
  from the decimal string; securedness, risk state, 24h change, staleness and drawdown bands; Screen F date rules.
- `presentation/components/screens/PortfolioSecurednessScreen.tsx`: summary bar, sortable and filterable loan
  table, deterioration waterfall, concentration by asset, regime override, freshness indicator, 60 s poll, 15 s
  timeout, error and retry banners. Spot prices tick from the valuation stream, and a price move refreshes
  securedness at most every 30 s. Calendar shows as unavailable (deferred, §4).
- `presentation/components/screens/DrawdownHistoryScreen.tsx`: LTV chart with the four margin levels and regime
  overlay, drawdown table (drill down to a loan and back), 5-point frequency histogram, date range checks
  (no future end, at most 36 months), data-as-of indicator. Margin call history and model validation show as
  unavailable (Margin Monitor in screen-g-workflow; model validation outside the MVP).
- `application/shell/screenRegister.ts`: Screen G is built in `screen-g-workflow` (register v0.1.1).

## Tests

693 passing (`jest`), `tsc --noEmit` and `next build` clean, no new lint errors. Component tests are named by
scenario: SC-PS-01, 02, 04, 09, 10, 12, 13, 15, 16, 19 to 22; SC-DH-01, 03, 04, 11 to 13, 15 to 19. The client
parsers were also checked against real responses from the BFF branch.

## Security

- No token or secret in the browser; calls are same-origin with the session cookie, and a 401 ends the session.
- Nothing is stored in localStorage or sessionStorage; screen state is in memory only.
- Every role check is the BFF's; the screen shows the permission message on 403.

## Follow-ups

- Screen A SC-PS-03 labels states "Normal / At Risk / Under-secured / Critical", which differs from the contract's
  five states and the S7 badge names used here. To fix in the screen spec.
- Export (CSV, PDF, PNG) is OP-0804, outside the MVP slice.
