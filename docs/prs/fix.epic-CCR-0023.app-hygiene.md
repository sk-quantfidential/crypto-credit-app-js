# fix(epic-CCR-0023): make the proof of concept a clean, secure base for the MVP

## Summary

**What**: Restores a working, blocking lint gate (Next.js 16 removed `next lint`) and
fixes the 28 errors it found. Corrects the docs that claimed a production-ready MVP.
Holds money and collateral quantities as exact decimals and writes them as decimal
strings. Adds a nonce-based Content Security Policy, security headers and self-hosted
fonts. Records which security review findings this closes.

**Why**: This is the `app-hygiene` milestone of epic-CCR-0023, the first coding step in
turning the proof of concept into the compliant MVP. The BFF contracts in
trading-system-ecosystem-specs send amounts as decimal strings, PSAS-TRAD-001 T-01
needs a CSP to protect the session cookie, and PSAS validation finding V-10 asked for
CSP, security headers, self-hosted fonts and an HTTPS-only allowlist.

**Impact**: The app looks and behaves the same. Saved portfolios now store amounts as
decimal strings; portfolios saved in the old numeric form still load. Every page is now
rendered per request, which a CSP nonce needs.

## Epic/Milestone Reference

**Epic**: epic-CCR-0023 (crypto-credit MVP thin slice)
**Milestone**: app-hygiene
**Specs**: TSE `specs/apps/crypto-credit/app_mvp_bff_endpoints.md`,
`security/crypto-credit/PSAS-TRAD-001.md` (T-01, P9),
`security/crypto-credit/psas-component-validation.md` (V-10)

## Type of Change

- [x] Bug fix (non-breaking change that fixes an issue)
- [x] Documentation update
- [x] CI/CD or tooling change
- [x] Dependency update

## Files Changed

### Core Changes

- `src/domain/value-objects/Decimal.ts` - new exact BigInt-backed decimal; maps to
  `common.v1.Decimal { value, scale }`; parse rejects exponents and grouping.
- `src/domain/value-objects/Money.ts` - rebuilt on Decimal at cent scale, half-even;
  `toJSON` writes a decimal string. `amountUSD` stays as an approximate `number` for
  the in-browser analytics.
- `src/domain/entities/Loan.ts`, `Portfolio.ts`, `src/domain/value-objects/CryptoAsset.ts` -
  principal, risk capital and collateral quantity (8 places) serialise as decimal
  strings; `fromJSON` also reads legacy numbers.
- `src/proxy.ts`, `src/infrastructure/security/security-headers.ts` - per-request nonce
  CSP (scripts nonce-only, no `unsafe-inline`/`unsafe-eval` in production), static
  headers (nosniff, DENY framing, no-referrer, Permissions-Policy, COOP, CORP, HSTS
  outside dev).
- `next.config.ts` - static headers, `poweredByHeader: false`.
- `src/app/layout.tsx`, `src/app/globals.css` - fonts through `next/font/google`
  (self-hosted at build time); root layout renders per request.
- `src/infrastructure/security/outbound-allowlist.ts` - HTTPS only.
- Lint fixes in the dashboard pages, `MarketDataProvider`, `Navigation`, the edit modals,
  charts and domain JSON types (hooks order, state reset during render, typed JSON).

### Tests

- `tests/unit/domain/value-objects/Decimal.test.ts` - parsing, arithmetic, rounding,
  proto mapping, legacy numbers.
- `Money`, `CryptoAsset`, `Loan`, `Portfolio` tests - decimal-string JSON, exact
  arithmetic, legacy JSON still loads.
- `src/infrastructure/security/__tests__/security-headers.test.ts` - CSP directives,
  nonce strength, headers.
- `outbound-allowlist.test.ts` - plain http rejected.
- `AssetPricePanel.test.tsx` - passed a prop that does not exist, so CSV export was never
  exercised; fixed, which also exposed a wrong mock method.

### Documentation

- `README.md`, `CLAUDE.md`, `INSTRUCTIONS.md`, `TODO.md`, `PROJECT_SUMMARY.md` - status is
  proof of concept, versions match `package.json`, and the TSE specs and PSAS are named
  as the authority.
- `docs/security/SECURITY_REVIEW_2026-12.md`, `SECURITY_AUDIT_PLAN.md` - remediation
  status.

### Configuration

- `eslint.config.mjs` - flat config (Next.js core-web-vitals + TypeScript); `lint` is
  `eslint .`.
- `jest.config.mjs` - ESM, so ESLint can lint it.
- `.github/workflows/validation.yml` - lint blocking, unit tests run, the summary job
  fails when any validation job fails.

## Quality Assurance

### Testing Completed

- [x] **Unit Tests**: `npx jest`: 32 suites, 618 tests passed (574 before this branch).
- [x] **Type check**: `npx tsc --noEmit` clean.
- [x] **Lint**: `npm run lint`: 0 errors, 31 warnings (unused variables, left for later).
- [x] **Build**: `npm run build` succeeds; all routes are dynamic and the proxy is active.
- [x] **Manual Testing** (production build, headless Chromium): `/dashboard`,
  `/dashboard/scenarios`, `/dashboard/drawdown` and `/dashboard/correlations` render with
  no CSP violations or console errors, make no requests outside the app's origin, and
  use the self-hosted Rajdhani font. `curl -I` shows the CSP and all static headers.

### Validation Checks Passed

- [x] Code linting/formatting
- [x] Type checking
- [x] Build successful
- [ ] All CI checks passed (pending on this PR)

## Breaking Changes

**Breaking**: No

**Details**: The JSON form of `Money`, `Loan`, `Portfolio` and `CryptoAsset` now carries
decimal strings. Readers accept both forms, so saved browser data still loads.

## Deployment Notes

Standard deployment process. The CSP allows a BFF on another origin only if
`NEXT_PUBLIC_API_BASE_URL` is HTTPS; the MVP plan serves the BFF from the same origin.

## Security Considerations

**Security Impact**: Medium (improvement)

**Details**:
- Nonce CSP limits XSS, which protects the HttpOnly session cookie that the BFF will
  issue (T-01).
- `style-src-attr 'unsafe-inline'` remains, because React and Recharts render `style`
  attributes. Attribute styles cannot run script.
- Every page now renders per request, as nonces require.

**Mitigations**: CSP and header values are unit-tested and checked against a production
build.

## Dependencies

### Added

- `eslint@^10`, `eslint-config-next@16.5.1` (dev) - `next lint` no longer exists.

`npm audit --omit=dev`: 0 vulnerabilities. The 18 moderate advisories are in dev tooling.

## Rollback Plan

**Rollback Steps**:
1. Revert the squash commit on `main`.

**Rollback Risk**: Low. Saved data written as decimal strings would not load in the old
code, which only matters for browser localStorage demo data.

## Documentation Updates

- [x] README.md updated
- [x] TODO.md updated

## Reviewer Notes

**Focus Areas**:
- The decimal boundary: amounts are exact when stored or sent; the Monte Carlo, VaR and
  PD analytics still use `number` through `amountUSD`. Those calculations move behind the
  BFF in later milestones.

**Known Issues**:
- 31 lint warnings (unused variables).
- Security review findings still open: F-06, F-10, F-17, F-18, F-20, F-21, F-25, F-26,
  part of F-27, F-28.

**Follow-up Work**:
- epic-CCR-0023 `bff-foundation` (crypto-credit-api-py) and `app-shell`, which adds login
  and the Security Context panel.

## Checklist

- [x] Code follows project style guidelines
- [x] Self-review of code completed
- [x] Documentation updated to reflect changes
- [x] Tests added for new functionality
- [x] All tests passing locally
- [x] PR title follows convention
- [x] Branch name follows convention
- [x] No merge conflicts with target branch
