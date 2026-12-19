# feat(epic-CCR-0023): put every screen inside a signed-in, role-aware shell

## Summary

**What**: Adds the application shell (GUI-02). Sign-in and sign-out go through the BFF, and the session's summary
(name, roles, expiry, CSRF token) is held in memory only. The header shows the environment badge, role-filtered
navigation, the user, the Security Context control and sign-out on every route. The Security Context panel (GUI-01)
loads from `GetSecurityContext`. Users who open a screen without its role see a not-authorised page, and a session
that ends mid-work is handled. The proof-of-concept pages move to a labelled demo area at `/demo`, which is hidden in
Production. Adds a typed BFF client for session, security context and the collateral valuation stream.

**Why**: The `app-shell` milestone of epic-CCR-0023. The screens built next (screens-a-f) need a signed-in session,
a CSRF token for writes and the panel, and the demo pages must not be mistaken for real ones.

**Impact**: Every route except `/` and `/signed-out` now needs a BFF session. `/dashboard/*` redirects to `/demo/*`.
Screens A, F and G are placeholders until screens-a-f. Locally, set `CCR_APP_BFF_ORIGIN` to proxy `/api/v1` to
the BFF. Elsewhere an ingress serves both under one origin, so the `__Host-` session cookie stays first-party.

## Epic/Milestone Reference

**Epic**: epic-CCR-0023 (crypto-credit MVP thin slice)
**Milestone**: app-shell
**Specs**: TSE `standards/ui_screen_api_specification_standard.md` v1.4.0 (GUI-01, GUI-02),
`specs/apps/shared/app_shell_screen_spec.md` v0.1.1, `specs/apps/crypto-credit/app_shell_screen_register.md` v0.1.0,
`specs/apps/shared/app_security_context_panel_screen_spec.md`, `specs/apps/crypto-credit/app_mvp_bff_endpoints.md` §2.
Paired PRs: TSE #15 (`Screen-SHELL` screen ID), crypto-credit-api-py #3 (BFF registers it).

## Changes

- `src/application/shell/`: the screen register (view role per screen from B5, demo pages, Production rule) and session
  rules (same-origin return path, sign-in URL, 2-minute expiry warning).
- `src/application/ports/IBffClient.ts`, `src/infrastructure/bff/FetchBffClient.ts`: the BFF port and its fetch
  adapter. Same-origin credentials, `X-CSRF-Token` on logout, `ErrorResponse` mapped to `BffError`, and
  UNAUTHENTICATED reported to the shell.
- `src/presentation/components/shell/`: SessionProvider, AppShell, AppHeader, EnvironmentBadge, ExpiryWarning,
  SecurityContextPanel, DemoBanner and the shell pages (not authorised, not found, session ended, placeholder).
- `src/app/`: sign-in page `/`, `/signed-out`, placeholders `/portfolio` (A), `/history` (F) and `/margin` (G);
  `dashboard/` moved to `demo/` with the banner and the demo navigation.
- `next.config.ts`: `/dashboard` redirects, and the optional `/api/v1` rewrite to `CCR_APP_BFF_ORIGIN`, which must be
  https outside development.

## Testing

- `npx jest`: 644 passed (36 suites). New: shell scenarios SC-SH-01 to 05, 07 and 08, and the register, session rules
  and BFF client.
- `npx tsc --noEmit`, `npm run lint` (0 errors; existing warnings only) and `npm run build` all pass.
- SC-SH-06 (sign-in failed message) is on the sign-in page. It needs the app router, so it is not unit-tested; it is
  covered by the dev-deploy-acceptance walk-through.

## Security

- No token, ID token or refresh token in the browser. Nothing is written to localStorage, sessionStorage or
  `document.cookie` (SC-SH-05 checks this).
- Return paths are same-origin relative only, mirroring the BFF's own check.
- Role-aware navigation is a convenience; the BFF checks every call.
- The demo area fails closed: it is hidden whenever the environment is unknown, Production or DR.

## Follow-ups

- Whether an open price stream renews the session is decided with the first live screen (screens-a-f).
- The historic price-series query joins the BFF client when the BFF serves it (screens-a-f).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01RPZmHi6H8r5csXiB5JL4Qv
