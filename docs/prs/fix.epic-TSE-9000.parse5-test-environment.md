# fix(epic-TSE-9000): move the test DOM to jsdom 29 to clear the parse5 advisory

## Summary

**What**: Replaces `jest-environment-jsdom` with a small Jest environment on jsdom 29, which
brings parse5 8.1.1.

**Why**: The OSV check fails on parse5 7.3.0 (GHSA-wp8c-jm64-5g84 / CVE-2026-133245, CVSS 8.7).
Two consecutive low surrogates in parsed HTML throw an uncaught `RangeError` and can crash the
Node process. Versions 7.0.0 up to 8.1.1 are affected; there is no patched 7.x.

**Impact**: Test tooling only. parse5 arrived solely through `jest-environment-jsdom`
(jsdom and @types/jsdom) and is not in the production dependency tree. No application code changes.

## Epic/Milestone Reference

**Epic**: epic-TSE-9000 (Cleanup)
**Milestone**: parse5 test environment

## What Changed

- `package.json` / `package-lock.json`: `jest-environment-jsdom` removed;
  `@jest/environment-jsdom-abstract` and `jsdom` ^29.1.1 added. Every changed package in the
  lockfile is a dev dependency. Most of the diff is npm merging duplicate Jest 30.5 packages.
- `jest.environment.mjs`, `jest.config.mjs`: the environment, using Jest's supported way to
  choose a jsdom version.
- `MarketDataProvider.ssr.test.tsx`: replaces the "SSR compatibility" test, which deleted
  `window`. jsdom 29 makes `window` non-deletable, as in browsers. The new test renders with
  `react-dom/server` in a Node environment, where there really is no `window`.
- `jest.setup.js`: mocks `matchMedia` only when `window` exists, so Node-environment tests can run.

## Alternatives Considered

- **Updating `jest-environment-jsdom`**: its latest release (30.5.2) still requires jsdom 26 and parse5 7.
- **An npm override forcing parse5 8 under jsdom 26**: outside the range jsdom 26 declares, and ESM-only.
- **jsdom 30 or 31**: also patched, but they need Node 24.15 or later; jsdom 29 supports all of Node 24.

## Testing

- Before: `npm ls parse5` shows 7.3.0, under `jest-environment-jsdom` only.
- After: only parse5 8.1.1; `npm ls parse5 --omit=dev` is empty.
- `npm test` 693/693 pass; type check, lint (0 errors) and `next build` pass.
- `npm audit --audit-level=high` passes, dev dependencies included. 19 moderate findings remain in
  dev tooling; none in production.

## Deployment Notes

Nothing to deploy. Branches open before this merges (PR #48) need updating from main for their OSV
check to pass. When Jest ships an environment on jsdom 28 or later, `jest.environment.mjs` can be dropped.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
