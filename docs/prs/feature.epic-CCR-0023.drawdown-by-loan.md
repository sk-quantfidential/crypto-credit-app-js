# feature.epic-CCR-0023.drawdown-by-loan

## Summary

**What**: The Drawdown screen in the layout Kingo approved. The portfolio view shows each loan's distance to its margin
call. The loan view shows LTV with the loan's own levels, its events, and the collateral price below, on one date axis.

**Why**: The old chart was an average LTV over the portfolio with one set of levels. It hid the loan that is in trouble,
and it could not say what a loan held on a past date.

**Impact**: Drawdown opens on the distance chart. The drawdown table, frequency chart, cure statistics and top-up
behaviour are still there, in "More analysis", which is closed until opened.

Implements `app_drawdown_ltv_history_screen_spec.md` v0.6.0 and `app_drawdown_ltv_history_bff_spec.md` v0.8.0.

## Epic/Milestone Reference

**Epic**: epic-CCR-0023
**Milestone**: `drawdown-by-loan`

## Type of Change

- [x] New feature
- [x] Needs the BFF change of the same milestone. Merge that one first.

## Files Changed

- `src/application/screens/timeChart.ts`: chart geometry as pure functions: scales, ticks, line pieces, label placing.
- `src/application/screens/loanHistory.ts`: the words and look-ups for loans, events and corrections.
- `LoanHistoryChart.tsx`, `MarginDistanceChart.tsx`: the charts, drawn as SVG. Recharts could not give two panels one
  cursor, an event strip and labels at the end of each line.
- `LoanHistoryView.tsx`, `PortfolioHistoryView.tsx`, `MarginCallTable.tsx`, `MoreAnalysis.tsx`: the parts of the screen.
- `DrawdownHistoryScreen.tsx`: filters, "As known on", loading and failures. It loads margin calls once for the whole
  screen, so `MarginCallPanels.tsx` no longer loads them itself.
- `screens.ts`, `IBffClient.ts`, `FetchBffClient.ts`: the new BFF fields and `GET /history/margin-distance`.

## Behaviour worth knowing

- LTV, distances and level prices come from the BFF. The app only places them.
- A calculated price is drawn as a short-dashed line, and named in the legend and the details line.
- While prices load, the screen shows what there is and asks again every 10 seconds.
- If margin call records cannot be read, the screen says so. It never says "none".
- What is shown keeps the filters it was loaded with, so a failed load never puts old data under new filters.
- Figures of a past range, or of a past "As known on" date, are never called "now".
- If the drawdown figures cannot be read, the distances still show, and the figures read "Not known".
- The old screen's default clock was a new function on each render, which made it load again after every answer. Fixed.

## Quality Assurance

- `npm run type-check`: clean. `npm run lint`: 0 errors. `npm test`: 265 tests in 19 suites passed. `npm run build`:
  succeeded.
- Production build in Chromium against the live services (Pricing Oracle with real Coinbase prices, Portfolio Manager,
  Margin Monitor, BFF; sign-in faked): both views, one year, 60 days and three days, "As known on", arrow keys, and an
  800 px window. No Content Security Policy errors.
- A separate fresh review found no blockers. Its findings are fixed here.

## Security Considerations

No new outbound host, no browser storage, no new dependency. Text from the BFF is rendered as text.

## Rollback Plan

Revert the squash commit. The BFF still answers the old screen's requests.

## Reviewer Notes

- The example loans were all recorded on the day the demo was loaded, so "As known on" an earlier date shows no data.
- Not in this change: CSV, PNG and PDF export, and the borrower, regime, outcome and loan status filters.
