# SAST — CodeQL and Semgrep

Purpose
- Continuously analyze the codebase for security issues (injection, unsafe patterns, quality concerns) using industry-standard tools.

Workflows (already added)
- CodeQL: GitHub **default setup** (Settings → Code security), not a workflow file. Scans
  JavaScript/TypeScript and the GitHub Actions workflows with the `extended` query suite,
  on every push and PR to `main` and weekly. Runs appear in Actions as "CodeQL Setup".
- Semgrep: `.github/workflows/semgrep.yml` (OSS rulesets + custom checks in `.semgrep/custom.yml`)

Semgrep custom rules include
- Disallow `eval` and `new Function`.
- Warn on Node execution primitives (`child_process`, `vm`).
- Warn on hardcoded external `fetch("http(s)://...")` to encourage an allowlist and server-side calls.
- Flag suspicious base64 decode patterns.

How to validate
1. Push a commit or open a PR.
2. GitHub → Actions → ensure the "CodeQL Setup" and Semgrep runs succeed.
3. GitHub → Security → Code scanning alerts: verify both tools report findings (if any) and status.
4. Review `semgrep.sarif` and CodeQL results in the Security tab.

Local (optional)
- Semgrep via Docker (same image and rules as CI): `docker run --rm -v "$PWD:/src" -w /src semgrep/semgrep:1.189.0 semgrep scan --metrics=off --config p/ci --config p/javascript --config p/owasp-top-ten --config .semgrep/custom.yml --json --output semgrep.json`
- CodeQL local runs require GitHub CLI setup; prefer CI for simplicity.

Next steps
- Calibrate Semgrep false positives via `.semgrep/` suppressions or rule tweaks.
- Consider failing PRs on `HIGH` severity once baseline is addressed.
