# PR: feat(epic-CCR-0023): show Screen A's RAG Risk State with its drivers and dimensions

> Branch: `feature.epic-CCR-0023.screens-a-f` · Milestone: `screens-a-f` (app part)

## Summary

Follows PR #47, which merged Screens A and F with the five risk states. This PR moves the app to the specs merged in
TSE PR #16: Screen A spec v0.4.0, Screen F spec v0.4.0 and their BFF specs v0.4.0, with the Loan Risk State Standard
v0.1.0. It needs the matching BFF change (crypto-credit-api-py PR #5); against the BFF on `main` the Risk State
fields are missing.

## Changes

- `application/dtos/screens.ts`: `RiskState` is `GREEN` / `AMBER` / `RED`. Rows carry `riskStateComplete`,
  `riskStateDrivers`, `riskReview` and `riskDimensions` (dimension, status incl. `GREY` and `NOT_APPLICABLE`, reason,
  operation status, flags, as of); the summary carries `incompleteRiskStateCount`. `marginCallTriggerLtv` is gone.
- `infrastructure/bff/FetchBffClient.ts`: maps the new fields; no longer reads `margin_call_trigger_ltv`.
- `application/screens/presentation.ts`: labels Green, Amber, Red; S7 colours (Green #1a7a1a, Amber #f5c842, Red
  #c0392b bold, Grey #95a5a6 for unknown, no badge for not applicable); dimension names; "Refresh due" and
  "Credit review" labels.
- `presentation/components/screens/PortfolioSecurednessScreen.tsx` (SC-PS-03, SC-PS-10): the badge names its drivers,
  shows "Refresh due" for a performance refresh, and is dashed and marked "(incomplete)" when a dimension is unknown.
  Clicking the badge opens the row to every dimension with its status, reason and any operation status; drivers are
  outlined. The filter offers Green, Amber and Red. The summary shows counts for the three states and, when any,
  the number of incomplete states. The Critical pulse is gone. The screen never derives a state from securedness.
- `presentation/components/screens/DrawdownHistoryScreen.tsx`: the Margin Call line is removed; the chart draws
  Initial LTV, "Maintenance (margin call)" in #e67e22, and Liquidation, as Screen F S7 v0.4.0 says.

## Tests

`tsc --noEmit` clean, `eslint` no errors (only warnings already on `main`), `jest` 700 passing. New or rewritten:
SC-PS-03 (Red badge with driver and the dimension view; Amber with "Refresh due"; Green marked incomplete with a low
securedness, so the state is not derived from it), SC-PS-10 with the Red filter, the RAG presentation rules, the BFF
client mapping of every new field, and Screen F's three level lines.

## Security

No new data, routes or outbound calls. Reasons come from the BFF as text and are rendered as text.

## Follow-ups

- Margin operation status (for example an issued call) appears once the Margin Monitor reports it
  (screen-g-workflow).
