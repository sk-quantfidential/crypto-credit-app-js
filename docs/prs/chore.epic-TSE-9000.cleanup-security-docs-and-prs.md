# chore(epic-TSE-9000): clean up security docs and align branch tooling before new work

## Summary

**What**: Restores docs that were left on deleted local branches, groups the security
docs under `docs/security/`, and records a review of the security controls against
current practice. Also makes the branch tooling accept the dot-form naming standard
and fixes a `validate-all.sh` bug that failed every clean markdown run.

**Why**: The repo had been idle since late 2025. Before new work starts, its docs and
validation tooling need to match the current conventions (`type.epic-XXX-NNNN.scope`
branches, PR docs at `docs/prs/<branch-name>.md`). The 2025 security controls also need
an honest status.

**Impact**: Docs, shell scripts and two GitHub workflows only. No application code
changes.

## Epic/Milestone Reference

**Epic**: epic-TSE-9000 (repository hygiene and cleanup)
**Milestone**: Cleanup security docs and PRs

## Type of Change

- [x] Documentation update
- [x] Bug fix (`validate-all.sh` markdown check)
- [x] CI/CD or tooling change (branch naming rules, `pr-checks.yml`, `validation.yml`)

## What Changed

- **Restored docs**: `docs/VERCEL_DOMAINS.md` and the Phase 2/3 PR records, recovered
  from deleted local branches.
- **`docs/security/`**: the audit plan and the SAST, SBOM and secrets guides moved here.
  The security-audit plugin manifest and README, and the gitleaks hook installer, now
  use the new paths. Historical PR records keep their original wording.
- **`docs/security/SECURITY_REVIEW_2026-12.md`**: 28 findings, ranked by severity, with
  sources and a suggested fix order. Headline: most controls exist but do not gate
  anything today (scans cannot fail, no SARIF upload, no branch protection, gitleaks
  action broken on current runners). No controls were changed by this PR.
- **Markdown lint**: removed stray `%` lines and disabled MD060 (table pipe spacing). That
  rule postdates the existing PR records, so it is disabled rather than reformatting them.
- **Branch naming**: one shared parser, `scripts/lib/branch-naming.sh`, now serves
  `pre-push-hook.sh`, `validate-all.sh`, `create-pr.sh` and `pr-checks.yml`. Before this
  there were four diverging copies. It accepts `type.epic-XXX-NNNN.scope` and still
  accepts legacy `type/epic-XXX-NNNN-scope` branches. `validation.yml` now runs on pushes
  to dot-form branches.
- **`pr-checks.yml`**: the branch name and PR title are passed via `env:` instead of
  inline `${{ }}`. This closes review finding F-04 (script injection) for those steps.
- **`validate-all.sh`**: the markdown check now uses markdownlint's exit code.
  `markdownlint-cli2` always prints a banner, so the check could never pass before.
- **`TODO.md` / `TODO-HISTORY.md`**: milestone tracked, then archived.
- **Removed `CLAUDE-1.md` and `.safe-backup/CLAUDE.md`**: identical stale copies that described
  a different app and pointed at skill files that no longer exist.

## Testing

- `bash scripts/tests/test-branch-naming.sh`: 35 passed. Each test was written
  failing before the fix.
- `bash scripts/tests/test-validate-all-markdown.sh`: 4 passed. Each test was written
  failing before the fix.
- Ran the `pr-checks.yml` `run:` steps locally against dot-form, slash-form, malformed
  and Dependabot branches, and against an injection payload. Results were as
  intended, and the payload was not executed.
- `npx markdownlint-cli2`: 0 issues across all tracked markdown.
- `npm run type-check`: clean.
- `npm test`: 30 suites, 574 tests passed.
- `scripts/validate-all.sh`: passes.

## Known Issues

- `npm run lint` fails on `main` as well as here. `next lint` was removed in Next.js 16,
  and the repo has no ESLint config (review finding F-12). It is left for the security
  remediation work.
- Other review findings are recorded but not fixed here. The suggested order is in
  `docs/security/SECURITY_REVIEW_2026-12.md`.

## Deployment Notes

No runtime or deployment impact.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
