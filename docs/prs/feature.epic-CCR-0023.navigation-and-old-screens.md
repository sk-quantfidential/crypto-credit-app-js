# feature.epic-CCR-0023.navigation-and-old-screens

## Summary

**What**: A configurable navigation, on the left by default, and the removal of every old demo page.

**Why**: Kingo, 2026-12-28: rename "Demo" to "Portfolio Overview", promote Drawdown to the top level, keep the
navigation usable as screens are added, and remove the old implementations once their specs and backlog items exist.

**Impact**: Users see three buttons: Portfolio Overview (Portfolio Securedness), Drawdown (Drawdown & LTV History) and
LTV Limits & Exceptions. Correlations, Scenarios, Optimisation and Calendar have no page until their backlog items are
built.

## Epic/Milestone Reference

**Epic**: epic-CCR-0023
**Milestone**: `navigation-and-old-screens`

## Type of Change

- [x] New feature
- [x] Breaking change: `/demo/*` and the `/dashboard` redirects are gone and return "Page not found"

## Files Changed

- `src/application/shell/navigationLayout.ts`: position, order, hidden screens and collapse, with no browser storage.
- `ScreenNavigation.tsx`, `ArrangeNavigation.tsx`, `AppShell.tsx`, `AppHeader.tsx`: the navigation and its Arrange panel.
- `screenRegister.ts`: a navigation label and short code per screen; the demo register is gone.
- `retiredBrowserStorage.ts`: deletes the loans and prices that the old demo left in users' browsers.
- `src/app/not-found.tsx`: a page for addresses that no longer exist.
- Removed: `src/app/demo/` and all code reachable only from it (in-browser risk models, made-up prices, Coinbase
  import, CSV export, browser storage repository), with the tests of that code.
- `SessionProvider.tsx`: sign-out now reaches the signed-out page or the identity provider. Before, on `main` too, the
  shell started a new sign-in at the same moment and cancelled it.
- `CLAUDE.md`, `README.md`, `AGENTS.md`: rewritten, because they described the removed demo. `INSTRUCTIONS.md`,
  `PROJECT_SUMMARY.md` and `docs/ANALYSIS.md` described nothing else and are deleted.

## Quality Assurance

- `npm run type-check`: clean. `npm run lint`: 0 errors, 15 warnings.
- `npm test`: 199 tests in 17 suites passed. The count falls because the removed code's tests went with it.
- `npm run build`: succeeded.
- Production build in Chromium against the BFF with its stand-in data: left, top, collapsed and narrow layouts, Arrange,
  Reset, keyboard focus, sign-out, the Drawdown link, and "Page not found" for `/demo/scenarios`.

## Security Considerations

The app no longer calculates risk, holds a price or writes to browser storage. The outbound allowlist stays.

## Dependencies

Removed `date-fns`, which only the demo used. None added.

## Rollback Plan

Revert the squash commit. Demo data already deleted from a browser does not come back.

## Reviewer Notes

- The layout lasts until the page is reloaded. Saving it needs the per-user preferences store (backlog item
  `save-navigation-layout`).
- The specs (trading-system-ecosystem-specs #27) and backlog (crypto-credit-project-plan #27) are merged.
- `TODO.md` still mentions the old demo as history.
