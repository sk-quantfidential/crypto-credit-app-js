# Secrets & History Scanning — Gitleaks

<!-- Secrets detection and prevention documentation. -->

Purpose
- Detect committed or historical secrets and prevent future leaks.

CI Setup (already added)
- `.github/workflows/gitleaks.yml` runs on push/PR with full history (`fetch-depth: 0`).
- Uploads `gitleaks.json` as an artifact for each run.
- Uses `.gitleaks.toml` for basic path allowlisting; extend as needed.

Local Usage (optional)
Option A — Native
- Install: https://github.com/gitleaks/gitleaks#install
- Run: `gitleaks detect --no-banner --redact --report-format json --report-path gitleaks.json --verbose --config .gitleaks.toml`

Option B — Docker
- `docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:latest detect --source=/repo --no-banner --redact --report-format json --report-path /repo/gitleaks.json --verbose --config /repo/.gitleaks.toml`

Pre-commit Hook (recommended)
- Create `.git/hooks/pre-commit` with:
  ```sh
  #!/usr/bin/env sh
  gitleaks protect --staged --no-banner --redact --verbose --config .gitleaks.toml || exit 1
  ```
- `chmod +x .git/hooks/pre-commit`

Handling Findings
- Redact/rotate any discovered secrets immediately; document the rotation where relevant.
- Add targeted allowlist entries only when necessary (e.g., false positives).
