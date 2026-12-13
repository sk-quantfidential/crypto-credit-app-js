# PR: Security Epic TSE-0002 — Phase 3 (Secrets & History)

<!-- PR documentation for Phase 3 — Secrets & History -->

Summary
- Introduces secrets detection in CI using Gitleaks with full-history scanning and artifact retention.
- Provides a configurable allowlist and developer docs including a pre-commit hook to prevent future leaks.

Scope of Changes
- CI Workflow
  - `.github/workflows/gitleaks.yml`: runs on push/PR to `main`, `security/**`, and `deploy/**`; uploads `gitleaks.json`.
- Configuration
  - `.gitleaks.toml`: baseline allowlist for noisy paths (`node_modules`, `.next`, `proto`, etc.).
- Documentation
  - `docs/SECURITY_SECRETS.md`: local usage (native/Docker), pre-commit hook instructions, and handling findings.
- Audit Plan Update
  - `docs/SECURITY_AUDIT_PLAN.md`: Phase 3 marked CONFIGURED with evidence pointers.

Rationale
- Detect leaked credentials early and continuously across the full Git history.
- Provide developers with a frictionless way to prevent accidental leaks before commit.

Risk/Impact
- CI-only changes and documentation. No runtime impact.
- Gitleaks false positives can be tuned via `.gitleaks.toml`.

Validation
- GitHub → Actions → "Gitleaks Secrets Scan" shows successful runs and attaches `gitleaks.json`.
- Local: `gitleaks detect --no-banner --redact --report-format json --report-path gitleaks.json --verbose --config .gitleaks.toml`.

Follow-ups (Phase 4)
- Expand supply-chain checks (npm audit policies) and ensure Dependabot remediation PRs are triaged promptly.
