# Security Controls Review — December 2026

Review date: 2026-12-13. Branch: `chore.cleanup-security-docs-and-prs`.

## Scope and method

The TSE-0002 security controls (docs under `docs/security/`, GitHub workflows,
`.gitleaks.toml`, `.semgrep/`, Dependabot, CODEOWNERS and the vendored
`.claude/plugins/security-audit` plugin) were written in Oct–Nov 2025. This
review checks them against current best practice.

Four reviewers worked in parallel, one per area: SAST, SBOM and dependency
scanning, secrets, and npm supply chain with CI hardening. Each had to cite
current official sources. Live repository settings were read with `gh api`
(read-only). The high-severity and contested claims were then re-checked by
hand against the repo.

This is a findings list only. Nothing has been changed yet.

Severity: **High** means a control is broken, missing or bypassable today.
**Medium** means it is outdated or weaker than current practice. **Low** covers
hygiene and documentation drift. **Info** is context only.

> Caveat: several facts below are dated after mid-2026 and came from the
> reviewers' web research rather than independent confirmation: the Node 20
> runner removal, gitleaks-action v3, the CISA 2026 SBOM minimum elements,
> GA of workflow lockfiles, and the codeql-action v3 deprecation date. Check
> the linked source before acting on any of them.

## Headline

Most of the controls exist on paper but **do not currently protect anything**:

- No workflow has run recently. Several are `disabled_inactivity`.
- Most scans are configured so they can never fail.
- No results reach the GitHub Security tab.
- `main` has no branch protection.
- The gitleaks job cannot run on current runners.

The audit plan marks Phases 0–5 as COMPLETED. That overstates their effect.

---

## High

### F-01 Scans can never fail, and nothing gates merges

- **Evidence:**
  - Errors are swallowed in four workflows:
    - `sbom.yml:51`: Grype has `continue-on-error: true` and no `--fail-on`.
    - `osv.yml:31-32`: `|| true` plus `continue-on-error`.
    - `semgrep.yml:38`: `continue-on-error`.
    - `backdoor-recon.yml:32,38`: `continue-on-error`.
  - `package.json` `scan:osv` ends in `|| true`.
  - Live settings: `branches/main/protection` returns 404 and there are no
    rulesets.
- **Contradicts:** `SECURITY_SBOM.md` ("treat high/critical as must-fix"), and
  the audit plan's COMPLETED status for Phases 1, 2 and 4.
- **Fix:**
  - Make the scans fail on high severity: `grype --fail-on high` or
    `anchore/scan-action` `severity-cutoff`, and drop `|| true`.
  - Add a `main` ruleset: PR required, required status checks (CodeQL,
    gitleaks, npm-audit, OSV, dependency review), code-scanning merge
    protection.
- **Sources:**
  [CISA Shai-Hulud alert](https://www.cisa.gov/news-events/alerts/2025/09/23/widespread-supply-chain-compromise-impacting-npm-ecosystem)

### F-02 No scan results reach the Security tab

- **Evidence:**
  - `codeql.yml:43` sets `upload: false`.
  - Semgrep, Grype and OSV only upload artifacts. No workflow has an
    `upload-sarif` step.
  - The docs (`SECURITY_SAST.md`, `SECURITY_SBOM.md`, audit plan) say alerts
    appear under Security → Code scanning.
  - `osv.yml` grants `security-events: write` but never uses it.
- **Fix:**
  - Remove `upload: false`.
  - Add `github/codeql-action/upload-sarif@v4` with a distinct `category`
    each for Semgrep, Grype and OSV.
- **Sources:**
  [Uploading SARIF](https://docs.github.com/en/code-security/code-scanning/integrating-with-code-scanning/uploading-a-sarif-file-to-github)

### F-03 Actions pinned to mutable tags, and the repo doesn't require SHA pins

- **Evidence:**
  - Every `uses:` in every workflow is a tag (`@v4`, `@v5`, `@v0`, `@v2`…).
  - Live settings: `sha_pinning_required: false`, `allowed_actions: all`.
  - This is the attack path of the tj-actions/changed-files compromise
    (CVE-2025-30066).
- **Fix:**
  - Pin every action to a full SHA with a `# vX.Y.Z` comment.
  - Turn on the "require SHA pinning" policy and restrict allowed actions.
  - Evaluate workflow lockfiles (`gh actions-lock`), which GitHub positions as
    the successor to in-file pinning.
- **Sources:**
  [Secure use reference](https://docs.github.com/en/actions/reference/security/secure-use),
  [SHA-pinning policy](https://github.blog/changelog/2025-08-15-github-actions-policy-now-supports-blocking-and-sha-pinning-actions/),
  [Workflow lockfiles GA](https://github.blog/changelog/2026-10-28-github-actions-workflow-lockfiles-are-generally-available),
  [CISA CVE-2025-30066](https://www.cisa.gov/news-events/alerts/2025/03/18/supply-chain-compromise-third-party-github-action-cve-2025-30066)

### F-04 Script injection in `pr-checks.yml`

- **Evidence:**
  - Lines 38, 73, 77 and 112 put `${{ github.head_ref }}` and
    `${{ github.event.pull_request.title }}` straight into `run:` scripts.
  - The file has no `permissions:` block.
  - The repo is public, so anyone can open a PR with a crafted title or
    branch name.
  - Impact is limited: the trigger is `pull_request`, and the default token is
    read-only.
- **Fix:**
  - Pass the values through `env:` and quote them (`"$PR_TITLE"`).
  - Add `permissions: {}`.
  - Lint workflows with zizmor (see F-24).
- **Sources:**
  [Secure use reference](https://docs.github.com/en/actions/reference/security/secure-use),
  [zizmor audits](https://docs.zizmor.sh/audits/)

### F-05 The gitleaks CI job can no longer run

- **Evidence:** `gitleaks.yml` uses `gitleaks/gitleaks-action@v2`, which runs
  on Node 20. The action's README says v2 stops working once Node 20 is
  removed from hosted runners (2026-09-16).
- **Fix:** Move to `gitleaks-action@v3` (Node 24), SHA-pinned, or run the CLI
  directly (see F-17).
- **Sources:**
  [gitleaks-action README](https://github.com/gitleaks/gitleaks-action)

### F-06 The local pre-commit hook never scans on Ubuntu/WSL

- **Evidence:**
  - `scripts/install-gitleaks-hook.sh` writes a `#!/usr/bin/env sh` hook
    that runs `if ! command -v gitleaks &> /dev/null`.
  - On Debian/Ubuntu, `/bin/sh` is dash, and `&>` is bash-only. Under dash
    the "not installed" branch always runs, and the hook then `exit 0`s
    without scanning. Reproduced locally.
  - When gitleaks really is missing, the hook also lets the commit through
    instead of blocking it.
- **Fix:**
  - Use `>/dev/null 2>&1`.
  - Better, move to a versioned hook manager (pre-commit framework,
    lefthook or husky) running `gitleaks git --pre-commit --staged`.

### F-07 CODEOWNERS is placeholder-only

- **Evidence:**
  - `.github/CODEOWNERS` uses `@your-org/maintainers`, `@your-org/devops` and
    `@your-org/security`. `GET /codeowners/errors` reports 3 unknown owners.
  - The repo is on a personal account, so teams cannot exist.
  - `plugin.json` names an outside organisation's team as reviewers.
  - Phase 0 marks CODEOWNERS as COMPLETED.
- **Fix:** Use `@sk-quantfidential`, or move the repo to an organisation with
  real teams. Fix the `plugin.json` reviewers to match.

### F-08 CI isn't running at all

- **Evidence:** `gh run list` shows no recent runs. Backdoor-recon, CodeQL and
  Scorecard are `disabled_inactivity`.
- **Fix:** Re-enable the workflows once F-01 to F-05 are fixed, and confirm a
  green run of each.

---

## Medium

### F-09 Dependabot gaps

- **Evidence:**
  - `.github/dependabot.yml` covers `npm` only, with no `github-actions`
    entry. Earlier action bumps (e.g. `2ee66408`) came from a config that no
    longer exists. The plugin's own template does include `github-actions`.
  - There is no explicit `cooldown`.
  - Live settings: Dependabot alerts are off (`/vulnerability-alerts` returns
    404) and Dependabot security updates are disabled.
  - The audit plan Phase 4 claims "Dependabot PRs".
- **Fix:**
  - Add the `github-actions` ecosystem. It is needed anyway to keep SHA pins
    current (F-03).
  - Add `cooldown:` (e.g. 7 days, 30 days for major versions). Security
    updates bypass the cooldown.
  - Enable Dependabot alerts and security updates.
- **Sources:**
  [Dependabot options](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference),
  [CISA Shai-Hulud alert](https://www.cisa.gov/news-events/alerts/2025/09/23/widespread-supply-chain-compromise-impacting-npm-ecosystem)

### F-10 No npm install-script policy or release-age gate

- **Evidence:**
  - There is no `.npmrc` and no `allowScripts` in `package.json`.
  - `validation.yml` runs plain `npm ci`, so install scripts execute in CI.
    Only `npm-audit.yml` uses `--ignore-scripts`.
  - The lockfile has install scripts in `sharp`, `unrs-resolver` and
    `fsevents`.
  - Shai-Hulud and the chalk/debug compromise spread through install scripts
    and freshly published versions.
- **Fix:**
  - Commit an `allowScripts` allowlist (`npm approve-scripts`).
  - Set `min-release-age=7` in `.npmrc`.
  - Use `--ignore-scripts` on CI jobs that don't need a build.
  - npm v12 blocks dependency install scripts by default; plan for it.
- **Sources:**
  [npm config](https://docs.npmjs.com/cli/v11/using-npm/config),
  [npm v12 breaking changes](https://github.blog/changelog/2026-06-24-upcoming-breaking-changes-for-npm-v12/)

### F-11 Semgrep runs through a deprecated action

- **Evidence:**
  - `semgrep.yml` uses `returntocorp/semgrep-action@v1`. The repo says the
    project is deprecated.
  - Docs reference the old `returntocorp/semgrep` image.
- **Fix:**
  - Run the `semgrep/semgrep` container with `semgrep scan … --sarif-output`
    directly, and remove `continue-on-error`.
  - Note the licensing: Semgrep CE is LGPL-2.1, but registry rules (`p/ci`,
    `p/javascript`, `p/owasp-top-ten`) are under the Semgrep Rules License.
    Internal CI use is fine.
  - Opengrep is a rule-compatible LGPL fork if vendor-neutrality matters.
- **Sources:**
  [semgrep-action](https://github.com/returntocorp/semgrep-action),
  [Semgrep sample CI configs](https://docs.semgrep.dev/semgrep-ci/sample-ci-configs),
  [Semgrep OSS changes](https://semgrep.dev/blog/2024/important-updates-to-semgrep-oss),
  [Opengrep](https://github.com/opengrep/opengrep)

### F-12 Linting is broken, and the "ESLint security rules" claim is false

- **Evidence:**
  - `package.json` `"lint": "next lint"`. `next lint` was removed in
    Next.js 16.
  - There is no ESLint config and no `eslint-plugin-security`.
  - `validation.yml:184-187` turns any lint failure into `exit 0`.
  - The "type checking passed" message prints unconditionally, and the
    summary job ignores its `needs` results.
  - Audit plan Phase 2 lists "ESLint security rules" as COMPLETED.
- **Fix:**
  - Run the `next-lint-to-eslint-cli` codemod to get a flat-config ESLint
    setup.
  - Add `eslint-plugin-security`, or correct the claim.
  - Make the gate blocking.
- **Sources:** [Next.js 16 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16)

### F-13 CI uses Node 18, which is EOL and below Next 16's minimum

- **Evidence:**
  - `validation.yml:85,120,165` use `node-version: '18'`.
  - Next 16 requires Node 20.9 or later.
  - There is no `.nvmrc` and no `engines` field.
- **Fix:** Use `node-version-file` with an `.nvmrc` on current LTS, add
  `engines`, and bump `setup-node`.
- **Sources:** [Node releases](https://nodejs.org/en/about/previous-releases)

### F-14 No least-privilege `permissions` at the top of workflows

- **Evidence:**
  - `pr-checks.yml`, `validation.yml`, `codeql.yml` and `semgrep.yml` have no
    top-level block.
  - `scorecards.yml` uses `read-all`.
  - `actions/checkout` keeps the default `persist-credentials: true`
    everywhere except Scorecard.
  - The gitleaks action wants `pull-requests: write` to comment on PRs, or
    `GITLEAKS_ENABLE_COMMENTS: false`.
- **Fix:**
  - Put `permissions: {}` at the top of every workflow.
  - Grant scopes per job, e.g. `security-events: write` only where SARIF is
    uploaded.
  - Set `persist-credentials: false`.

### F-15 Floating `:latest` images and outdated action majors

- **Evidence:**
  - `anchore/grype:latest` (`sbom.yml:47,49`) and
    `ghcr.io/google/osv-scanner:latest` (`osv.yml:30`).
  - `actions/checkout@v5`/`@v4`, `upload-artifact@v4` and `setup-node@v4`/`@v6`
    are behind their current v7 majors.
- **Fix:**
  - Pin images by digest, or use the versioned `anchore/scan-action` and
    `google/osv-scanner-action` (v2).
  - Bump the actions, SHA-pinned per F-03.
- **Sources:**
  [osv-scanner-action](https://github.com/google/osv-scanner-action/releases),
  [checkout](https://github.com/actions/checkout/releases)

### F-16 No scheduled scans, and the "full history" secret scan isn't one

- **Evidence:**
  - SBOM, OSV and npm-audit only trigger on push or PR, so new CVEs against
    an unchanged `main` go unnoticed.
  - The gitleaks action only scans the pushed or PR commit range. The
    `fetch-depth: 0` comment and the docs claim a "full history scan".
- **Fix:**
  - Add a weekly `schedule:` to SBOM, OSV and npm-audit.
  - Add a scheduled whole-repo secret scan with a baseline file.

### F-17 gitleaks is in maintenance mode, and commands and config are outdated

- **Evidence:**
  - The gitleaks README says it is "feature complete" (security patches
    only). Its author now builds Betterleaks (MIT), billed as a drop-in
    replacement.
  - `protect` and `detect` (hook, docs, `package.json`) are deprecated in
    favour of `gitleaks git` and `gitleaks dir`.
  - `.gitleaks.toml` uses the legacy `[allowlist]` form.
  - It skips **all** `*.test.*`/`*.spec.*` files and `proto/`.
  - Its path regexes are unanchored and unescaped.
- **Fix:**
  - Update the commands.
  - Narrow the allowlist, and use `gitleaks:allow` or `.gitleaksignore` for
    false positives instead.
  - Evaluate Betterleaks, or TruffleHog verified mode for history scans.
- **Sources:**
  [gitleaks README](https://github.com/gitleaks/gitleaks),
  [Betterleaks coverage](https://www.helpnetsecurity.com/2026/03/19/betterleaks-open-source-secrets-scanner/)

### F-18 GitHub-native push protection isn't documented or fully used

- **Evidence:**
  - Secret scanning and push protection are on, but non-provider patterns and
    validity checks are off.
  - The secrets docs don't mention push protection, the only server-side
    control that can't be skipped with `--no-verify`.
- **Fix:**
  - Document push protection as the primary control, with gitleaks as
    defence in depth.
  - Enable non-provider patterns and validity checks.
  - Note: on a private repo, push protection needs GitHub Secret Protection,
    which is paid.
- **Sources:**
  [Push protection](https://docs.github.com/en/code-security/secret-scanning/introduction/about-push-protection)

### F-19 No dependency review on PRs

- **Evidence:** No workflow uses `actions/dependency-review-action`.
- **Fix:** Add `actions/dependency-review-action` (v5); it's free on public
  repos. It blocks PRs that add vulnerable or licence-denied dependencies.
- **Sources:**
  [About dependency review](https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/about-dependency-review)

### F-20 The SBOM is unsigned and below the 2026 minimum elements

- **Evidence:** The only integrity check is a sha256 stored alongside the SBOM.
  The 2026 CISA minimum elements add a signature, component hashes, licences
  and generation context.
- **Fix:**
  - Attest the SBOM with `actions/attest` (`sbom-path`), which replaces the
    deprecated `attest-sbom`. This needs a subject artifact such as a
    `next build` tarball.
  - Pin the SBOM format (`spdx-json@2.3`, or CycloneDX 1.6+).
- **Sources:**
  [actions/attest](https://github.com/actions/attest),
  [CISA SBOM minimum elements](https://www.cisa.gov/resources-tools/resources/2025-minimum-elements-software-bill-materials-sbom)

### F-21 Custom Semgrep rules miss ESM and Next.js server code

- **Evidence:**
  - The `.semgrep/custom.yml` rules only match CommonJS
    `require('child_process')` and `require('http')`, not ESM `import` or
    `node:` specifiers.
  - The `fetch` rule only matches literal URLs, so it misses
    `CoinbaseImporter.ts:66`.
  - Nothing covers server actions, `route.ts`, `proxy.ts`,
    `dangerouslySetInnerHTML` or `NEXT_PUBLIC_*` secrets.
  - Impact is low today because there are no route handlers or server
    actions, but CCR-0003 will add an API backend dependency.
- **Fix:**
  - Add ESM and `node:` patterns.
  - Add taint-mode rules for server inputs flowing into `fetch` or `exec`.
  - Consider the registry's Next.js and React rulesets.

---

## Low

### F-22 Stale branch and PR conventions in workflows

- **Evidence:**
  - Push filters use slash-form `security/**`, `deploy/**` and `feature/**`
    (sbom, osv, npm-audit, validation). Current branches are dot-form
    `<type>.epic-XXX-NNNN.<scope>`, so feature branches get no push scans.
  - `pr-checks.yml` hard-codes `PROJECT_CODE: 'TSE'` and slash-form branch
    names, so **this branch's PR would fail it**.
  - Any title containing `(deps):` skips validation, which is a trivial
    bypass.
- **Fix:** Update the filters to `main` plus PR triggers, or dot-form globs.
  Align `pr-checks.yml` with the CCR conventions.

### F-23 CodeQL configuration

- **Evidence:** `codeql.yml` runs Autobuild. JavaScript/TypeScript should use
  `build-mode: none`.
- **Fix:**
  - Switch to `build-mode: none` and remove the Autobuild step.
  - `security-and-quality` is valid but noisier than `security-extended`.
  - Drop the unverifiable "200+ rules" claim from the audit plan.
- **Sources:**
  [CodeQL advanced setup](https://docs.github.com/en/code-security/code-scanning/creating-an-advanced-setup-for-code-scanning/customizing-your-advanced-setup-for-code-scanning)

### F-24 No workflow security linter

- **Evidence:** Neither zizmor nor actionlint runs, and CodeQL doesn't scan
  the `actions` language.
- **Fix:** Add zizmor to CI, or add `actions` to the CodeQL languages. Either
  would have caught F-03, F-04 and F-14.

### F-25 npm audit details

- **Evidence:** `npm-audit.yml` runs `npm audit` with the legacy `--production`
  flag and never runs `npm audit signatures`.
- **Fix:**
  - Use `--omit=dev`.
  - Add `npm audit signatures` after `npm ci` to verify registry signatures
    and provenance.
  - Add `"private": true` to `package.json` to prevent an accidental publish.
- **Sources:** [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit)

### F-26 Small secrets-hygiene gaps

- **Evidence:**
  - `.gitignore` `.env.*` also ignores `.env.example`.
  - No doc states "never put secrets in `NEXT_PUBLIC_*`". Current usage is
    safe: only `NEXT_PUBLIC_API_BASE_URL` is exposed.
  - The gitleaks action needs a `GITLEAKS_LICENSE` if the repo moves to an
    organisation.
  - `VERCEL_DOMAINS.md` doesn't cover Vercel's write-only "Secret" env type or
    OIDC.
- **Fix:**
  - Add `!.env.example` to `.gitignore`.
  - Add the `NEXT_PUBLIC_*` rule to `SECURITY_SECRETS.md`.
  - Cover Vercel env handling once the app has real backend credentials.
- **Sources:**
  [Next.js env vars](https://nextjs.org/docs/app/guides/environment-variables),
  [Vercel sensitive env vars](https://vercel.com/docs/environment-variables/sensitive-environment-variables)

### F-27 Documentation and plugin drift

- **Docs vs. implementation:**
  - `SECURITY_SBOM.md` gives the wrong workflow and artifact names and
    describes reports that are never produced. `npm-audit.yml` is
    undocumented.
  - The audit plan's Phase 1 command produces Syft JSON, but CI produces SPDX.
  - Phase 0 claims lockfile enforcement, but `validation.yml` falls back to
    `npm install`.
  - The gitleaks upload step uploads `gitleaks.json`, which is never created,
    so the 90-day evidence claim isn't met.
  - `SECURITY_SAST.md` lists 4 custom rules; the file has 9.
- **Plugin:**
  - `plugin.json` `githubActions` lists `codeql-action v3`, but the workflows
    use v4. It also lists `scorecard-action v2.4.0` and
    `returntocorp/semgrep-action`.
  - Its `branchPattern` and `commitPattern` are the old slash form.
  - It references files that don't exist:
    `docs/security/SECURITY_BACKDOOR_RECON.md`,
    `…phase-4-supply-chain-scan.md` and
    `…phase-5-obfuscation-backdoor-recon.md`. The real PR docs are
    `…phase-4-supply-chain.md` and `…phase-5-backdoor-recon.md`.
- **Cosmetic:**
  - Stray `%` lines open `SECURITY_SAST.md`, `SECURITY_SBOM.md`,
    `SECURITY_SECRETS.md` and `VERCEL_DOMAINS.md`.
  - "risk-engine-js" headers remain in `.semgrep/custom.yml`,
    `.gitleaks.toml` and the workflows.
- **Phases 4 and 5:** neither has a doc under `docs/security/`.

### F-28 `.gitignore` conflicts with tracked files

- **Evidence:**
  - `.gitignore` ignores `.claude/` and `AGENTS.md`, yet 39 files under
    `.claude/` are tracked and `validation.yml:33` requires `AGENTS.md`.
  - New plugin files won't be picked up by `git add`.
- **Fix:** Decide which way to go: un-ignore `.claude/plugins/`, or stop
  tracking it.

---

## Info

- **npm tokens:** classic npm tokens were revoked in Dec 2025, and trusted
  publishing (OIDC) is now the recommended path. Not applicable: this package
  isn't published (see F-25 on `private`).
- **Dependency submission:** not needed. The dependency graph parses
  `package-lock.json` directly.
- **OSV CLI:** `osv-scanner -r .` is the legacy form. Prefer
  `osv-scanner scan source -r .`.
- **Duplicate artifact:** `anchore/sbom-action` `artifact-name` duplicates the
  manual `sbom` artifact upload.

## Still fine

- The default workflow token is read-only and cannot approve PRs.
- No workflow uses `pull_request_target` or `workflow_run`.
- `npm-audit.yml` uses `npm ci --ignore-scripts`, `lts/*` and a real
  `--audit-level=high` gate on production dependencies.
- `package-lock.json` is committed (lockfile v3).
- CodeQL is on the current major, v4, with a correct language ID, a weekly
  cron and a category.
- The Scorecard job is well-formed: `persist-credentials: false` and minimal
  job permissions.
- Concurrency groups and timeouts are set on the security workflows.
- gitleaks runs with `--redact` everywhere.
- `.gitignore` covers `.env*`, `*.pem` and `.vercel`, and no credential files
  are tracked.
- The `NEXT_PUBLIC_` vs server-only env split is used correctly in `src/`.
- `anchore/sbom-action` v0 is still the current major.
- Phases 6–10 of the audit plan are correctly not marked COMPLETED.

## Corrections made during consolidation

- One reviewer said `.claude/` is untracked. It is ignored, but 39 files
  under it are tracked (see F-28).
- One reviewer said Dependabot already updates GitHub Actions. Past bumps
  exist, but the current `dependabot.yml` covers npm only (see F-09).

## Suggested sequencing

1. **Repository settings, no code:**
   - Enable Dependabot alerts and security updates (F-09).
   - Enable the secret-scanning non-provider patterns and validity checks
     (F-18).
   - Fix CODEOWNERS (F-07).
2. **Workflow hardening, one branch:**
   - Inject-safe `pr-checks.yml` (F-04).
   - `permissions: {}` and `persist-credentials: false` (F-14).
   - SHA pins plus the Dependabot `github-actions` ecosystem (F-03, F-09).
   - Image digests and action bumps (F-15).
   - gitleaks v3 (F-05).
   - Semgrep CLI (F-11).
   - Node LTS (F-13).
   - Branch filters (F-22).
   - zizmor (F-24).
3. **Make scans meaningful:**
   - Fail thresholds (F-01).
   - SARIF uploads (F-02).
   - Schedules (F-16).
   - Dependency review (F-19).
   - Then a `main` ruleset with required checks (F-01).
   - Then re-enable the workflows and confirm green runs (F-08).
4. **Local and supply-chain controls:**
   - Hook fix or hook manager (F-06).
   - npm `allowScripts` and `min-release-age` (F-10).
   - Working ESLint (F-12).
   - gitleaks config cleanup (F-17).
5. **Docs:** correct the audit plan statuses and the drift in F-27 once the
   controls they describe actually work. SBOM attestation (F-20) and the
   Semgrep rule upgrades (F-21) can wait until the backend arrives (CCR-0003).

## Remediation status

Updated 2026-12-13 (after the meaningful-scans branch).

**Repository settings (changed directly on GitHub):**

- F-09: Dependabot alerts and Dependabot security updates are enabled.
- F-03: the repo requires actions pinned to a full commit SHA, and allows only
  GitHub-owned actions plus `anchore/sbom-action`, `gitleaks/gitleaks-action`,
  `ossf/scorecard-action` and `zizmorcore/zizmor-action`.
- F-01: `main` is protected by the "Protect main" ruleset: pull request
  required, nine status checks required, force pushes and deletion blocked,
  no bypass.
- F-02, F-23: CodeQL default setup is on, scanning JavaScript/TypeScript and
  the Actions workflows with the `extended` suite.
- F-18: Secret-scanning non-provider patterns and validity checks could not be
  enabled. GitHub accepted the request, but they stay disabled on this
  personal-account repo; they appear to need GitHub Secret Protection.

**Branch `fix.epic-TSE-0002.security-review-remediation`:**

- npm audit gate: high/critical production advisories cleared with
  `npm audit fix` (next 16.5.1, sharp 0.35.6, postcss 8.5.23).
- F-03: all actions pinned to full commit SHAs.
- F-04: no `${{ }}` expressions remain in any `run:` script.
- F-05: gitleaks-action v3.
- F-07: CODEOWNERS names `@sk-quantfidential`.
- F-09: Dependabot covers `github-actions`, and both ecosystems have a cooldown.
- F-11: Semgrep runs from the pinned official image.
- F-13: CI uses Node 24 via `.nvmrc`, and `engines` is set.
- F-14: explicit least-privilege `permissions` in every workflow, and
  `persist-credentials: false` on every checkout.
- F-15: scanner images pinned by version and digest, and actions at current
  majors.
- F-22: stale `security/**` and `deploy/**` push filters removed.
- F-24: zizmor workflow, reporting to the Security tab.

**Branch `ci.epic-TSE-0002.distinct-scan-job-names`:**

- The gitleaks and OSV jobs report distinct check names, so the ruleset can
  require each.

**Branch `ci.epic-TSE-0002.meaningful-scans`:**

- F-01: Grype fails on High or Critical, OSV-Scanner on CVSS >= 7.0, and
  Semgrep on ERROR-severity rules. Scan errors are no longer swallowed.
- F-02: Semgrep, Grype, OSV-Scanner and gitleaks upload SARIF to code
  scanning. The gitleaks artifact step, which uploaded nothing, is gone.
- F-08: every workflow runs. `codeql.yml` never had; it is retired in favour
  of default setup (F-23).
- F-16: npm audit, OSV-Scanner, SBOM/Grype and gitleaks run weekly; on
  schedule gitleaks scans the full history (0 findings, so no baseline is
  needed).
- F-19: dependency review fails PRs that introduce a High or Critical
  advisory.
- Fixed the findings that the new gates and CodeQL surfaced: five CodeQL
  alerts in `outbound-allowlist.test.ts`, and three Semgrep ERROR findings
  (script injection) in the plugin's `pr-checks.yml` template.

**Branch `fix.epic-CCR-0023.app-hygiene` (re-check 2026-12-14):**

- F-12: closed. Flat-config ESLint (`eslint.config.mjs`, Next.js
  core-web-vitals + TypeScript) runs through `eslint .`; the 28 errors it
  found are fixed without disabling rules; the lint job is blocking; unit
  tests run in CI; and the summary job now fails when any validation job
  fails. The audit plan no longer claims ESLint security rules: there is no
  `eslint-plugin-security`, and Semgrep's custom rules cover those patterns.
- F-27 (part): README, CLAUDE.md, INSTRUCTIONS.md, TODO.md and
  PROJECT_SUMMARY.md no longer claim a production-ready MVP or old versions.
- PSAS validation finding V-10 (TSE `psas-component-validation.md`): closed.
  Nonce-based CSP per request (`src/proxy.ts`), static hardening headers and
  HSTS (`next.config.ts`), fonts self-hosted through `next/font`, and the
  outbound allowlist accepts HTTPS only.
- `npm audit --omit=dev`: 0 vulnerabilities. The full tree has 18 moderate
  advisories, all in dev tooling (`glob` through the Jest toolchain); none
  ship in the app.

**Still open:** F-06, F-10, F-17, F-18 (docs, and the unavailable settings),
F-20, F-21, F-25, F-26, the rest of F-27, and F-28. Code-scanning merge
protection in the ruleset is the next step now that results reach the
Security tab.
