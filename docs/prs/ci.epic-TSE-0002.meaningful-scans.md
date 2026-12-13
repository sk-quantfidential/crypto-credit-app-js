# ci(epic-TSE-0002): make security scans able to block merges

## Summary

**What**: Step 3 of the December 2026 security review. Scan results go to the Security
tab, scans fail on high-severity findings, dependency and secret scans run weekly, and
PRs get dependency review. Also fixes the findings the new gates and CodeQL surfaced.

**Why**: The `main` ruleset requires these checks, but they could not fail, so a green
check only proved the scan ran (F-01). Results sat in artifacts nobody read (F-02).

**Impact**: PRs now fail on a High/Critical vulnerable dependency, an ERROR-severity
Semgrep finding or a leaked secret. Every gate passes on `main` today.

## Epic/Milestone Reference

**Epic**: epic-TSE-0002 (Comprehensive Security Audit)
**Milestone**: Meaningful scans

## What Changed

### Findings fixed first

- `outbound-allowlist.test.ts`: error-message assertions use literal strings instead
  of unanchored regexes like `/evil.com/` (5 high CodeQL alerts; test-only, assertions
  equally strict).
- `.claude/plugins/git_quality_standards/workflows/pr-checks.yml`: the template still
  inlined `github.head_ref` and the PR title in `run:` (3 Semgrep ERROR findings).

### CodeQL

- Removed `codeql.yml`: it never ran (zero runs, and a manual dispatch sat queued with
  no jobs). CodeQL default setup, enabled on the repo, now scans JS/TS and the workflows
  with the `extended` suite. `SECURITY_SAST.md` and the audit plan updated.

### Results to the Security tab (F-02)

- Semgrep, Grype, OSV-Scanner and gitleaks upload SARIF under their own categories.
- OSV writes SARIF and JSON; gitleaks uploads the `results.sarif` the action writes
  (the old step looked for a `gitleaks.json` that never existed).
- Fork PRs skip the upload (read-only token); results stay in artifacts.

### Gates (F-01)

| Scanner | Fails on | On `main` today |
|---------|----------|-----------------|
| Grype | High or Critical (`--fail-on high`) | 0 findings |
| OSV-Scanner | CVSS >= 7.0 | max 6.9 (glob, minimatch; dev only) |
| Semgrep | ERROR-severity rules | 0 (26 warnings, 42 info reported) |
| gitleaks | any leak (unchanged) | 0 in 141 commits |
| npm audit | high/critical (unchanged) | 0 |

Gates run after the SARIF upload, so failing runs still report. `continue-on-error`
and `|| true` are gone; OSV's exit 1 ("vulnerabilities found") is the only tolerated code.

### Schedules and dependency review

- npm audit, OSV, SBOM/Grype and gitleaks run every Monday, staggered from 06:10 UTC.
  On schedule, gitleaks scans the full history (F-16).
- New `dependency-review.yml`: fails a PR that introduces a High/Critical advisory (F-19).

### Docs

- `SECURITY_REVIEW_2026-12.md` remediation status updated, including the repo settings
  changed this session (ruleset, Actions policy, CodeQL default setup).

## Testing

- Every gate measured against `main` with the pinned images before enabling it.
- Semgrep and OSV gate steps (their exact `run:` scripts extracted from the YAML) tested
  against passing and failing fixtures, plus a missing results file (fails): 6/6.
- Grype `--fail-on high`: passes on the real SBOM; exits 2 on a lockfile with
  lodash 4.17.15 and still writes all 5 findings to SARIF.
- OSV SARIF output validated (SARIF 2.1.0).
- `npm test`, `npm run type-check` and `scripts/validate-all.sh` pass.

## Deployment Notes

- After merge, Dependabot PRs opened earlier need `@dependabot rebase` to pick up the
  new workflows.
- Follow-up: add the `dependency-review` check to the ruleset, and code-scanning merge
  protection now that results reach the Security tab.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
