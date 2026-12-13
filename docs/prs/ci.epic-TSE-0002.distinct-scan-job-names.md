# ci(epic-TSE-0002): give gitleaks and OSV jobs distinct check names

## Summary

**What**: Renames the `scan` job in `gitleaks.yml` to `gitleaks`, and in `osv.yml` to `osv`.

**Why**: Both jobs reported a status check named `scan`, so a ruleset on `main` could not
require them separately. This unblocks the branch ruleset for `main`.

**Impact**: Status check names only. The jobs themselves are unchanged.

## Epic/Milestone Reference

**Epic**: epic-TSE-0002 (Comprehensive Security Audit)
**Milestone**: Distinct scan job names

## What Changed

- `.github/workflows/gitleaks.yml`: job `scan` → `gitleaks`
- `.github/workflows/osv.yml`: job `scan` → `osv`
- `TODO-HISTORY.md`: milestone archived

Repository settings changed directly on GitHub at the same time: workflows must use
actions pinned to a full commit SHA, and only GitHub-owned actions plus
`anchore/sbom-action`, `gitleaks/gitleaks-action`, `ossf/scorecard-action` and
`zizmorcore/zizmor-action` are allowed. This PR's CI run is the first under those settings.

## Testing

- Both workflows parse as YAML, and their job keys are `gitleaks` and `osv`.
- `scripts/validate-all.sh` passes. Markdownlint: 0 issues.
- CI on this PR reports `gitleaks` and `osv` checks, and confirms the new Actions
  settings accept every workflow.

## Deployment Notes

None. After merge, a ruleset on `main` will require these checks by their new names.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
