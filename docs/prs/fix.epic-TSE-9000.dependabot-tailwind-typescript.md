# PR: fix(epic-TSE-9000): update Tailwind as a set and hold TypeScript at 6.0, because neither Dependabot PR works as raised

> Branch: `fix.epic-TSE-9000.dependabot-tailwind-typescript`

## Summary

**What**: Moves `tailwindcss` and `@tailwindcss/postcss` to 4.3.5 together, moves `typescript` to 6.0.3, and teaches
Dependabot both rules.

**Why**:

- #67 (TypeScript 7.0.2) cannot install. `ts-jest` accepts TypeScript below 7 and `typescript-eslint` below 6.1.0.
  Both need the JavaScript compiler API, which TypeScript 7 does not ship. 6.0.3 is the newest release both accept.
- #68 raises `tailwindcss` to 4.3.5 but leaves the PostCSS plugin, which compiles the CSS, on 4.1.17 with its own
  nested copy of `tailwindcss` 4.1.17.

**Impact**: Dependencies and Dependabot settings only; no application code changes. Replaces #67 and #68.

## Epic/Milestone Reference

**Epic**: epic-TSE-9000
**Related PRs**: #67, #68, #64

## Type of Change

- [x] Dependency update
- [x] CI/CD or tooling change

## Files Changed

- `package.json`, `package-lock.json`: the three version changes and what they require
- `.github/dependabot.yml`: a `tailwind` group, and an ignore rule for `typescript` 6.1.0 and later
- `README.md`, `CLAUDE.md`: version numbers

## Quality Assurance

- [x] `npm test -- --ci`: 44 suites, 742 tests passed
- [x] `npm run type-check`: passed
- [x] `npm run lint`: 0 errors, 46 warnings
- [x] `npm run build`: passed
- [x] `npm audit --audit-level=high`: no high findings (19 moderate)
- [x] Built CSS compared with `main`: mostly the same rules written more simply. Tailwind also changed its fallback
  font list, one focus-outline rule for iframes and one browser-support condition. Pages were not compared by eye.

## Notes

The "2 configurations not found" CodeQL warning on #67 and #68 is not caused by their changes. GitHub's CodeQL default
setup does not run on pull requests from Dependabot. The result is neutral and does not block merging; `main` is
scanned after each merge.

Remove the `typescript` ignore rule once `ts-jest` and `typescript-eslint` accept a newer version.

## Breaking Changes

**Breaking**: No

## Deployment Notes

Standard deployment process. Revert to roll back.
