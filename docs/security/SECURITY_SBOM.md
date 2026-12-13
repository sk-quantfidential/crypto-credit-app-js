% SBOM generation and vulnerability scanning procedures.
# SBOM & Inventory Procedures

Purpose
- Produce a reproducible Software Bill of Materials (SBOM) for this repository and scan it for known vulnerabilities.
- Store artifacts (SBOM + checksum + scan reports) to provide audit evidence.

Tooling
- Syft: generates SBOM (SPDX JSON).
- Grype: scans SBOM for CVEs.
- OSV-Scanner: scans source and manifests against OSV advisories.

CI Setup (already added)
- `.github/workflows/sbom.yml` (Syft + Grype + artifact upload + SARIF): runs on pushes to `main`, `security/**`, `deploy/**` and PRs to `main`.
- `.github/workflows/osv.yml` (OSV-Scanner + artifact upload): same triggers as above.

Local Usage (optional)
Prereqs: install binaries or run via containers.

Option A — Native binaries
- Syft: https://github.com/anchore/syft#installation
- Grype: https://github.com/anchore/grype#installation
- OSV-Scanner: https://github.com/google/osv-scanner#installation

Commands
- Generate SBOM: `npm run sbom:syft`
- Create checksum: `sha256sum sbom.spdx.json > sbom.spdx.sha256`
- Scan with Grype: `npm run scan:grype`
- Scan with OSV: `npm run scan:osv`

Option B — Docker (no local installs)
- Syft: `docker run --rm -v $PWD:/work anchore/syft:latest dir:/work -o spdx-json=/work/sbom.spdx.json`
- Grype: `docker run --rm -v $PWD:/work anchore/grype:latest sbom:/work/sbom.spdx.json -o table`

How to Validate in GitHub (CI)
1. Push a commit or open a PR.
2. Go to GitHub → Actions → "Security SBOM & Vulnerability Scan" and "OSV Dependency Scan".
3. Ensure both workflows succeed.
4. Under each run, check "Artifacts" for:
   - `sbom-artifacts` → contains `sbom.spdx.json` and `sbom.spdx.sha256`
   - `grype-results` → contains SARIF and human-readable reports
   - `osv-results` → contains `osv.results.json`
5. GitHub → Security → Code scanning alerts: confirm SARIF uploaded (alerts show if any).

Evidence Handling
- Keep SBOM + checksum as workflow artifacts. Do not commit SBOM to VCS.
- Record SBOM checksum in audit reports to tie results to a specific build.

Expectations & Remediation
- Treat high/critical findings as must-fix; remediate via dependency updates (Dependabot/Renovate) or mitigation notes if no upgrade path.
- Re-run workflows after remediation to confirm clean results.
