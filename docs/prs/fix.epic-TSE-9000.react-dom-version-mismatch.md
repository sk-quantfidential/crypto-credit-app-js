# PR: fix(epic-TSE-9000): move react and react-dom to 19.3.1 together, because React refuses to start on mismatched versions

> Branch: `fix.epic-TSE-9000.react-dom-version-mismatch`

## Summary

**What**: Moves `react` and `react-dom` to 19.3.1 together, with `@types/react` 19.3.4.

**Why**: Dependabot's PR #58 raised `react` to 19.3.1 but left `react-dom` on 19.2.0. React requires the two versions
to match exactly, so the unit tests fail there. PR #60 has the right fix, but its branch name
`fix/react-dom-version-mismatch` fails the "Validate PR Title and Branch" check.

**Impact**: Dependencies only; no application code changes. This replaces #58 and #60. Both of their commits are kept,
moved onto current `main` so the fix is also tested with Screen G (#59).

## Epic/Milestone Reference

**Epic**: epic-TSE-9000
**Related PRs**: #58, #60

## Type of Change

- [x] Bug fix (non-breaking change that fixes an issue)
- [x] Dependency update

## Files Changed

- `package.json`: `react` and `react-dom` ^19.3.1, `@types/react` ^19.3.4
- `package-lock.json`: the same, plus `scheduler` 0.28.0 and `csstype` 3.2.4, which they require

## Quality Assurance

- [x] `npm test -- --ci`: 44 suites, 734 tests passed
- [x] `npm run type-check`: passed
- [x] `npm run lint`: 0 errors, 44 warnings
- [x] `npm run build`: passed
- [x] `npm audit --audit-level=high`: no high findings (19 moderate)

## Breaking Changes

**Breaking**: No

## Deployment Notes

Standard deployment process. Revert to roll back.
