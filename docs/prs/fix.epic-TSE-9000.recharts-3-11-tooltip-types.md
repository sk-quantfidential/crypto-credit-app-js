# fix(epic-TSE-9000): bump recharts to 3.11.3 and accept its looser tooltip name type

## Summary

**What**: Bumps recharts 3.3.0 → 3.11.3 and fixes the one type error it causes.

**Why**: Dependabot PR #37 fails TypeScript type checking. Recharts 3.11 types the
Tooltip `formatter`'s `name` argument as `NameType | undefined`, but
`DrawdownLTVChart.tsx` annotated it as `string`.

**Impact**: No behaviour change. The formatter still shows LTV as `x.xx%` and passes
every other series through unchanged. Supersedes #37.

## Epic/Milestone Reference

**Epic**: epic-TSE-9000 (Cleanup)
**Milestone**: Recharts 3.11 tooltip types

## What Changed

- `package.json` / `package-lock.json`: recharts `^3.11.3`. The other lockfile changes are
  recharts' own dependencies (d3-* patch releases, reselect, a nested immer; clsx dropped).
- `DrawdownLTVChart.tsx`: the formatter's `name` parameter is inferred from Recharts
  instead of annotated `string`. The callback only compares it with `'LTV'`.

## Testing

- Red: `tsc --noEmit` with recharts 3.11.3 reports exactly one error, at
  `DrawdownLTVChart.tsx:134` (the other Tooltip formatter, in `PDCurveChart.tsx`, is unaffected).
- Green: 0 type errors; `npm test` 574/574 pass; `scripts/validate-all.sh` passes.
- `npm audit --omit=dev --audit-level=high`: clean.

## Deployment Notes

Close #37 after merging; Dependabot will also close it itself once main has 3.11.3.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
