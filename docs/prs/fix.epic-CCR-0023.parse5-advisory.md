# PR: fix(epic-CCR-0023): clear the parse5 advisory that fails the osv gate

> Branch: `fix.epic-CCR-0023.parse5-advisory` · Milestone: `screens-a-f` (CI hygiene)

## Summary

The `osv` check fails on `main` and on every PR: osv-scanner reports parse5@7.3.0, GHSA-wp8c-jm64-5g84 (CVSS 8.7),
which the gate blocks on. parse5 7 is reached only through the test DOM (`jest-environment-jsdom` -> `jsdom@26` and
`@types/jsdom@21`); no runtime code uses it, and there is no patched 7.x release. `jsdom@31` and `@types/jsdom@30`
use parse5 8.1.1.

## Changes

- `package.json`: `overrides` pin `jsdom` to `^31.3.0` and `@types/jsdom` to `^30.0.0` until
  `jest-environment-jsdom` depends on them itself. `package-lock.json` now holds only parse5 8.1.1.
- `tests/unit/presentation/components/common/MarketDataProvider.ssr.test.tsx` (new): jsdom 31 no longer lets a test
  delete `window`, which the old demo-area SSR test did. The new test renders the provider with
  `react-dom/server` in Jest's node environment, which is what server rendering actually is.
- `MarketDataProvider.test.tsx`: the window-deleting test is removed.
- `jest.setup.js`: the `matchMedia` mock runs only where there is a window, so node-environment suites can load.

## Tests

`tsc --noEmit` clean, `eslint` no errors (warnings unchanged), `jest` 693 passing, `npm audit --omit=dev` 0.

## Security

Dev and test dependencies only; the production bundle is unchanged.
