% This Markdown file documents Vercel domain mapping.
# Vercel Domain Mapping — Production / Preview

This document tracks domain mapping for Production and Preview environments and the required DNS.

## Domains
- Production: `risk-engine.yourco.com`
- Preview: `dev-risk-engine.yourco.com`

## Vercel Project Settings → Domains
- Add both domains to the project.
- Assign `risk-engine.yourco.com` to Production environment.
- Assign `dev-risk-engine.yourco.com` to Preview environment (optional but recommended).

## Cloudflare DNS
- CNAME `risk-engine` → `cname.vercel-dns.com` (Proxy: ON)
- CNAME `dev-risk-engine` → `cname.vercel-dns.com` (Proxy: ON)

## Cloudflare Access
- Create two self-hosted applications:
  - App: Risk Engine (Prod) → `https://risk-engine.yourco.com`
  - App: Risk Engine (Preview) → `https://dev-risk-engine.yourco.com`
- Policy for both: Allow emails ending with `@yourco.com` (One‑Time PIN provider)
- Suggested session duration: 24h

## Notes
- Only share the custom domains (not the `.vercel.app` URL); Access protects custom domains.
- If adding more environments (e.g., QA), repeat the pattern with a new subdomain.
