# PR: Security Epic TSE-0002 — Phase 2 (Static App Security Testing)

<!-- PR documentation for Phase 2 — SAST (CodeQL + Semgrep) -->

Summary
- Adds SAST workflows for JavaScript/TypeScript using CodeQL and Semgrep.
- Provides custom Semgrep rules enforcing disallowing dangerous primitives and flagging suspicious patterns.
- Documents validation steps and suggested next actions.

Scope of Changes
- CI Workflows
  - `.github/workflows/codeql.yml`: CodeQL analysis (security-and-quality queries); uploads to code scanning.
  - `.github/workflows/semgrep.yml`: Semgrep OSS rulesets + `.semgrep/custom.yml`; uploads SARIF to code scanning.
- Rules
  - `.semgrep/custom.yml`: disallow `eval` and `new Function`; warn on `child_process`/`vm` usage; flag hardcoded external `fetch("http(s)://...")`; flag suspicious base64 decode patterns.
- Documentation
  - `docs/SECURITY_SAST.md`: rationale, how to validate, and local run guidance.
- Audit Plan Update
  - `docs/SECURITY_AUDIT_PLAN.md`: Phase 2 marked COMPLETED with evidence pointers.

Rationale
- Establish continuous static analysis for injection opportunities, unsafe execution, and obfuscation markers.
- Publish findings to GitHub code scanning for visible, auditable results.

Risk/Impact
- CI-only changes and documentation. No runtime impact.
- Some rules may need tuning to reduce false positives.

Validation
- GitHub → Actions: verify "CodeQL" and "Semgrep" succeed on push/PR.
- GitHub → Security → Code scanning alerts: confirm CodeQL and Semgrep results appear (alerts only if issues found).

Follow-ups (Phase 3)
- Add secrets scanning (Gitleaks) and pre-commit protection.
