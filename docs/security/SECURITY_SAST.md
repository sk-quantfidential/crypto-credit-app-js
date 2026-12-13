% Static Application Security Testing documentation.
# SAST — CodeQL and Semgrep

Purpose
- Continuously analyze the codebase for security issues (injection, unsafe patterns, quality concerns) using industry-standard tools.

Workflows (already added)
- CodeQL: `.github/workflows/codeql.yml` (JS/TS; security-and-quality queries)
- Semgrep: `.github/workflows/semgrep.yml` (OSS rulesets + custom checks in `.semgrep/custom.yml`)

Semgrep custom rules include
- Disallow `eval` and `new Function`.
- Warn on Node execution primitives (`child_process`, `vm`).
- Warn on hardcoded external `fetch("http(s)://...")` to encourage an allowlist and server-side calls.
- Flag suspicious base64 decode patterns.

How to validate
1. Push a commit or open a PR.
2. GitHub → Actions → ensure CodeQL and Semgrep runs succeed.
3. GitHub → Security → Code scanning alerts: verify both tools report findings (if any) and status.
4. Review `semgrep.sarif` and CodeQL results in the Security tab.

Local (optional)
- Semgrep via Docker: `docker run --rm -v "$PWD:/src" returntocorp/semgrep semgrep --config p/ci --config p/javascript --config p/owasp-top-ten --config .semgrep/custom.yml --error --json --output semgrep.json`
- CodeQL local runs require GitHub CLI setup; prefer CI for simplicity.

Next steps
- Calibrate Semgrep false positives via `.semgrep/` suppressions or rule tweaks.
- Consider failing PRs on `HIGH` severity once baseline is addressed.

