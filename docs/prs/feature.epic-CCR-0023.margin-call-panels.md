# feature.epic-CCR-0023.margin-call-panels

## Summary

Screen F's margin call panels (TSE app_drawdown_ltv_history_screen_spec.md v0.4.1 SC-DH-05 to 08, BFF spec v0.5.0
GetMarginCallHistory). They read the BFF's `GET /history/margin-calls` (crypto-credit-api-py PR #9), which serves the
Margin Monitor's records; in the MVP those are a TEMPORARY demo history listed in the Security Context panel.

- **Margin call history (Panel 3).** A timeline with one marker per call, coloured by outcome: green cured, amber
  partially cured (still open), red liquidated, black default, a hollow red marker for an open call with nothing
  received, grey for a call cleared by exception. Hovering shows loan, trigger LTV, cure time and outcome. Below it
  are the cure, partial cure and non-cure rates as "Cure Rate: 40.0% (2/5)", the open and cleared-by-exception
  counts when there are any, and a cure time histogram in 2-hour bins with the median and the policy cure deadline.
- **Collateral top-up behaviour (Panel 4).** The BFF's borrower segments, with borrower count, average cure time and
  average top-up.
- **LTV chart.** The series' `margin_events` are drawn as vertical lines at the call date, in the outcome colour.
- The panels follow the date range, asset filter and loan drill-down (SC-DH-11) and Refresh. If the margin call
  records cannot be read, these two panels say so and the rest of the screen still shows (SC-DH-18).
- `FetchBffClient.getMarginCallHistory` and the DTOs keep amounts as decimal strings.

## Testing

`npx jest`: 742 pass (9 new). `npx tsc --noEmit`, `npm run build` clean; `npm run lint` has no errors and no new
warnings. Tests cover SC-DH-05 to 08, the filters and drill-down, the LTV markers, a failed load and an empty period,
and the client's query string and parsing.
