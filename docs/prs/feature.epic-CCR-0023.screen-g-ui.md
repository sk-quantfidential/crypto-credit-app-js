# PR: feat(epic-CCR-0023): let risk users run LTV limit changes from Screen G, signed with passkeys

> Branch: `feature.epic-CCR-0023.screen-g-ui` · Milestone: `screen-g-workflow` (app part)

## Summary

Builds Screen G, LTV Limits & Exceptions, to TSE screen spec v0.6.1 and BFF spec v0.5.3 (TSE PR #23), against the
routes in crypto-credit-api-py PR #8 (step-up and approver passkeys). Until BFF #8, Margin Monitor #3 and
approval-verifier-py #1 are merged and running, the approve and passkey panels have nothing to talk to; the read
panels work against the BFF on `main`.

A limit change is PSAS OP-0507 (L3): one person proposes, a different person approves with a fresh sign-in
(step-up, OP-0805) and a passkey signature over the instruction digest (P21), then it is deployed. Changing limits
never changes an existing loan; the book check only shows which loans sit above a limit until their next review.

## Changes

- `application/dtos/ltvLimits.ts`: contract shapes. LTVs stay decimal strings.
- `application/screens/ltvLimits.ts`: pure rules. LTVs shown to one decimal place (half-even, exact `Decimal`);
  typed percentages turned into exact ratios; S5 validation (0 < x < 1, Refund < Initial < Maintenance <
  Liquidation, a closed cell has no ceilings, rationale required); S7 badges and book-check colours; Expiring within
  30 days (SC-MC-09); audit colours (SC-MC-10); four-eyes (SC-MC-05).
- `application/ports/IBffClient.ts`: `ILtvLimitsClient` (limits, propose, approval challenge, approve, reject,
  deploy, book check, exceptions, audit trail, step-up, passkey options/register/activation challenge/activate);
  `BffError.stepUpRequired`.
- `application/ports/IPasskeyAuthenticator.ts` and `infrastructure/security/BrowserPasskeyAuthenticator.ts`:
  `navigator.credentials` with the JSON (base64url) forms the Approval Verifier uses; user verification required.
- `infrastructure/bff/FetchBffClient.ts`: the new endpoints; commands carry `X-CSRF-Token`.
- `presentation/components/screens/LtvLimitsScreen.tsx` and `/margin`: limit table with filters, propose form,
  pending proposals (approve with passkey, reject with rationale, deploy on an effective date), book check, exceptions,
  audit trail (only with `audit.read`), approver passkey registration and activation. Commands show only when the
  Security Context permits them. A `STEP_UP_REQUIRED` answer sends the browser to the IdP and back to `/margin`.
- Shell register: Screen G is named "LTV Limits & Exceptions" (register v0.1.2).

## Tests

`tsc --noEmit` clean, `eslint` no errors (warnings only, same kind as on `main`), `jest` 734 passing, `next build`
clean. New: Screen G scenarios SC-MC-01, 02, 03, 05, 06, 07, 08, 09, 10, 11, approval with a passkey, step-up
redirect, development stand-in message, read-only user, unavailable message, passkey registration; the rules; the
BFF client mapping; base64url and WebAuthn option and credential encoding.

## Security

- The assertion is the JSON text `{"challenge_id", "credential"}`; the private key never leaves the authenticator.
  The challenge is bound to the instruction digest by the verifier, not by the app.
- The app hides commands a user may not run, but the BFF and the Margin Monitor enforce roles, four-eyes and step-up.
- No tokens or keys are stored by the app. No `Permissions-Policy` blocks WebAuthn.
- Residual RR-07 stands (accepted for Dev/Staging under OD-11): a passkey cannot show the instruction it signs.

## Follow-ups

- Keycloak client needs `/api/v1/auth/step-up/callback` as a redirect URI.
- With the Margin Monitor's development HMAC stand-in the browser cannot sign; the screen says so.
- Paging of exceptions and audit trail (first page only for now); filters are applied in the browser.
