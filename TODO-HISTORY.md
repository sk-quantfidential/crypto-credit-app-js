<!-- markdownlint-disable MD025 -->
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
