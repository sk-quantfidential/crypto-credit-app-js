# fix(epic-TSE-0002): clear npm audit gate and harden GitHub Actions workflows

## Summary

**What**: Clears the high/critical production advisories that failed the npm audit
gate. Also applies Step 2 of `docs/security/SECURITY_REVIEW_2026-12.md`: every action
is pinned to a commit SHA at its current release, workflows run with least privilege,
scanner images are pinned by digest, Semgrep runs from its official image, CI runs on
Node 24, and zizmor now lints the workflows.

**Why**: CI was failing on 7 production advisories, including a critical one in
`next`. The workflows themselves had the supply-chain weaknesses the review found:
mutable action tags, `:latest` images, broad token permissions, a deprecated Semgrep
action, a gitleaks action that no longer runs, and Node 18.

**Impact**: Dependency patch/minor updates through the lockfile only. Otherwise CI
configuration only, with no application code changes.

## Epic/Milestone Reference

**Epic**: epic-TSE-0002 (Comprehensive Security Audit)
**Milestone**: Security review remediation — dependencies and workflow hardening

## Type of Change

- [x] Dependency update
- [x] CI/CD or tooling change

## What Changed

- **Dependencies**: `npm audit fix` (no `--force`), within existing semver ranges:
  next 16.0.1 → 16.5.1, sharp 0.34.4 → 0.35.6, postcss 8.5.6 → 8.5.23, plus browserslist,
  nanoid, source-map-js and baseline-browser-mapping. The production audit now reports
  0 vulnerabilities.
- **F-07**: CODEOWNERS names `@sk-quantfidential`. The placeholder `@your-org` teams
  can't exist on a personal-account repo. The plugin's owner variables are fixed to
  match.
- **F-09**: Dependabot also covers `github-actions` (grouped weekly), with a release
  cooldown on both ecosystems. Security updates are not delayed.
- **F-14**: explicit top-level `permissions` in every workflow (read-only, or none where
  jobs declare their own). Drops the unused `security-events: write` in `osv.yml` and
  Scorecard's `read-all`. Adds `persist-credentials: false` on every checkout.
- **F-03 / F-05 / F-15**: every `uses:` is pinned to a commit SHA, verified through the
  GitHub API, with a version comment. checkout, upload-artifact and setup-node move to
  v7, gitleaks-action to v3 (v2 no longer runs on hosted runners), codeql-action to
  v4.39.6 and scorecard-action to v2.6.0.
- **F-15**: Grype (v0.122.1) and OSV-Scanner (v2.7.1) images are pinned by digest.
  OSV-Scanner uses the v2 `scan source` syntax, in CI and in `npm run scan:osv`.
- **F-11**: Semgrep CE runs from the `semgrep/semgrep:1.189.0` image, pinned by digest,
  instead of the deprecated `returntocorp/semgrep-action`. Scan errors now fail the
  job; findings don't yet.
- **F-13**: `.nvmrc` (24) with `node-version-file` in all workflows, replacing Node 18,
  and `engines.node >= 20.9.0`.
- **F-22**: push triggers limited to `main`. The `security/**` and `deploy/**` filters
  matched no current branch.
- **F-24**: new `zizmor.yml` (action and tool pinned) reports workflow findings to the
  Security tab.
- **Docs**: a remediation status section in the review doc, and `SECURITY_SAST.md` and
  `SECURITY_SBOM.md` updated to match.

Repository settings changed directly on GitHub, not in this diff: Dependabot alerts and
Dependabot security updates are enabled.

## Testing

- `npm audit --omit=dev --audit-level=high` (the CI gate): 0 vulnerabilities.
- `npm run type-check`: clean. `npm test`: 30 suites, 574 tests passed.
- Ran the pinned OSV-Scanner, Grype and Semgrep images locally with the exact
  commands used in CI. All three produced valid JSON or SARIF. Semgrep ran 120 rules
  and returned 72 findings, which are left for the gating step.
- All workflows and `dependabot.yml` parse as YAML. No `uses:` remains without a SHA pin,
  and no `${{ }}` expression remains inside a `run:` script.
- `scripts/validate-all.sh` passes. Markdownlint: 0 issues.
- zizmor and actionlint were not run locally. zizmor runs in CI from this PR on.

## Known Issues

- `npm run build` fails while prerendering `/dashboard/scenarios`: `scenarioService` is
  null during SSR. The same failure occurs on `main` with next 16.0.1, so it predates
  this PR; it needs its own fix.
- `npm run lint` is broken (`next lint` was removed in Next.js 16). This is finding
  F-12, still open.
- After merge: enable "require actions pinned to a full-length commit SHA" in the
  repository Actions settings. That wasn't possible before the pins landed.
- The 18 remaining moderate advisories are in dev-only tooling.

## Deployment Notes

No application code changes. The dependency updates are patch/minor within existing
ranges.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
