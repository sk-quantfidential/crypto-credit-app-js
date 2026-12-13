<!-- markdownlint-disable MD025 MD024 -->
# Epic: TSE-9000 — Repository hygiene and cleanup

## Milestone: Cleanup security docs and PRs (`chore.epic-TSE-9000.cleanup-security-docs-and-prs`)

Tidy the repo after a long pause: restore docs orphaned on deleted branches, group
the security docs, review the security controls against current practice, and
align branch tooling with the dot-form naming standard before new work starts.

### Task 1 — one commit: docs(epic-TSE-9000): restore PR records and Vercel domain guide orphaned on deleted branches (`95961f9b`)

- [x] Recover `docs/VERCEL_DOMAINS.md` and the Phase 2/3 PR records from deleted local branches
- [x] Scan staged files for secret-like strings

### Task 2 — one commit: docs(epic-TSE-9000): group security docs under docs/security so upcoming work has one home (`f7fe278d`)

- [x] Move the four security docs into `docs/security/`
- [x] Update paths in the security-audit plugin manifest, its README and the gitleaks hook installer

### Task 3 — one commit: docs(epic-TSE-9000): record Dec 2026 review of security controls against current practice (`b653c0a5`)

- [x] Review SAST, SBOM, secrets and supply-chain/CI controls against current sources
- [x] Verify contested and high-severity claims against the repo
- [x] Write `docs/security/SECURITY_REVIEW_2026-12.md`

### Task 4 — one commit: style(epic-TSE-9000): make docs pass markdownlint without reformatting merged PR records (`22fd69df`)

- [x] Remove stray `%` lines and a trailing blank line
- [x] Disable MD060 for historical PR records

### Task 5 — one commit: chore(epic-TSE-9000): accept dot-form branches so the current naming standard passes checks (`a1788e94`)

- [x] Write failing behaviour test `scripts/tests/test-branch-naming.sh`
- [x] Add shared `scripts/lib/branch-naming.sh`
- [x] Use it in `pre-push-hook.sh`, `validate-all.sh`, `create-pr.sh` and `pr-checks.yml`
- [x] Add dot-form push filters to `validation.yml`; update `scripts/README.md`

### Task 6 — one commit: fix(epic-TSE-9000): stop validate-all failing clean markdown runs (`1b47bd31`)

- [x] Write failing behaviour test `scripts/tests/test-validate-all-markdown.sh`
- [x] Judge markdownlint by exit code instead of output

### Finalise milestone: docs(epic-TSE-9000): add PR doc and archive the cleanup milestone (this commit)

- [x] Format all files (no formatter configured; branch changes no JS/TS)
- [x] Fix all lint errors (markdownlint clean; `npm run lint` broken before this branch, see F-12)
- [x] Confirm full test suite passes
- [x] Write PR document at `docs/prs/chore.epic-TSE-9000.cleanup-security-docs-and-prs.md`
- [x] Archive completed tasks from `TODO.md` to `TODO-HISTORY.md`
- [x] Run `scripts/validate-all.sh` and confirm it passes

# Epic: TSE-0002 — Comprehensive Security Audit

## Milestone: Security review remediation — dependencies and workflow hardening (`fix.epic-TSE-0002.security-review-remediation`)

Clear the npm audit gate and apply Step 2 of `docs/security/SECURITY_REVIEW_2026-12.md`
(workflow hardening). Repository settings from Step 1 were changed directly on GitHub.

### Task 1 — one commit: fix(epic-TSE-0002): clear high/critical production advisories so the npm audit gate passes (`b97b64ab`)

- [x] `npm audit fix` (no `--force`); production audit reports 0 vulnerabilities
- [x] Type-check and tests pass; confirm build failure predates the change

### Task 2 — one commit: fix(epic-TSE-0002): name a real code owner (F-07) (`e5a49ed2`)

- [x] Replace placeholder `@your-org/*` teams in `.github/CODEOWNERS`

### Task 3 — one commit: ci(epic-TSE-0002): let Dependabot update actions with a release cooldown (F-09) (`e58deb4f`)

- [x] Add `github-actions` ecosystem and `cooldown` to `.github/dependabot.yml`

### Task 4 — one commit: ci(epic-TSE-0002): default workflows to least privilege (F-14) (`7f85b85c`)

- [x] Top-level `permissions: {}` (or read-only) in every workflow, scopes granted per job
- [x] `persist-credentials: false` on every checkout

### Task 5 — one commit: ci(epic-TSE-0002): pin actions to full commit SHAs at current releases (F-03, F-05, F-15) (`67557216`)

- [x] Pin every `uses:` to a SHA with a version comment
- [x] Bump checkout/upload-artifact/setup-node to v7, gitleaks-action to v3, codeql-action to v4.39.6

### Task 6 — one commit: ci(epic-TSE-0002): pin scanner images by digest (F-15) (`5894206f`)

- [x] Grype and OSV-Scanner images pinned by version and digest; OSV-Scanner v2 syntax

### Task 7 — one commit: ci(epic-TSE-0002): run Semgrep CLI directly instead of the deprecated action (F-11) (`4015d57f`)

- [x] Pinned `semgrep/semgrep` container, `semgrep scan --sarif-output`

### Task 8 — one commit: ci(epic-TSE-0002): run CI on a supported Node LTS (F-13) (`42133402`)

- [x] `.nvmrc`, `node-version-file` in workflows, `engines` in `package.json`

### Task 9 — one commit: ci(epic-TSE-0002): trigger scans on main pushes and PRs only (F-22) (`7bc1d669`)

- [x] Drop stale `security/**` and `deploy/**` push filters

### Task 10 — one commit: ci(epic-TSE-0002): lint workflows with zizmor (F-24) (`390a1332`)

- [x] Add a zizmor workflow

### Finalise milestone: docs(epic-TSE-0002): add PR doc and archive the remediation milestone (this commit)

- [x] Format all files (no formatter configured; no JS/TS changed)
- [x] Fix all lint errors (markdownlint clean; `npm run lint` broken before this branch, F-12)
- [x] Confirm full test suite passes
- [x] Write PR document at `docs/prs/fix.epic-TSE-0002.security-review-remediation.md`
- [x] Archive completed tasks from `TODO.md` to `TODO-HISTORY.md`
- [x] Run `scripts/validate-all.sh` and confirm it passes

# Epic: TSE-0002 — Comprehensive Security Audit

## Milestone: Distinct scan job names (`ci.epic-TSE-0002.distinct-scan-job-names`)

Give the gitleaks and OSV jobs distinct names so a `main` ruleset can require each
check separately.

### Task 1 — one commit: ci(epic-TSE-0002): give gitleaks and OSV jobs distinct check names (`fa75d976`)

- [x] Rename job `scan` to `gitleaks` in `gitleaks.yml` and to `osv` in `osv.yml`

### Finalise milestone: docs(epic-TSE-0002): add PR doc and archive the job-names milestone (this commit)

- [x] Format all files (no formatter configured; YAML only)
- [x] Fix all lint errors (markdownlint clean; `npm run lint` broken, F-12)
- [x] Confirm full test suite passes (no code changed)
- [x] Write PR document at `docs/prs/ci.epic-TSE-0002.distinct-scan-job-names.md`
- [x] Archive completed tasks from `TODO.md` to `TODO-HISTORY.md`
- [x] Run `scripts/validate-all.sh` and confirm it passes
