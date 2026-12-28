# crypto-credit-app-js — Claude instructions

Browser app for crypto credit risk management. Next.js 16 (App Router), TypeScript 6, Tailwind CSS 4, Recharts, Jest.
It talks only to its BFF, [crypto-credit-api-py](https://github.com/sk-quantfidential/crypto-credit-api-py).

> **Spec authority.** Screen, BFF, API and data specs live in
> [trading-system-ecosystem-specs](https://github.com/sk-quantfidential/trading-system-ecosystem-specs)
> (`specs/apps/crypto-credit/`, `specs/apps/shared/`, `standards/ui_screen_api_specification_standard.md`).
> Security authority is PSAS-TRAD-001 in that repo. Change the spec first, then the code.

The browser-only proof of concept (demo pages, made-up prices, in-browser risk models) was removed on 2026-12-28. It is
not a source: do not bring back its values, names or rules from git history.

## Layout

```
src/
├── app/                       # Routes: /portfolio (Screen A), /history (Screen F), /margin (Screen G),
│                              #   /market-prices/[symbol] (Screen I), sign-in pages
├── domain/value-objects/      # Decimal: exact money and prices
├── application/
│   ├── ports/                 # IBffClient, IMarketPricesClient, IPasskeyAuthenticator
│   ├── dtos/, screens/        # Screen data and presentation logic
│   └── shell/                 # Screen register, session, navigation layout
├── infrastructure/
│   ├── bff/                   # FetchBffClient, the only network access
│   ├── persistence/           # Clears the old demo's browser storage
│   └── security/              # Security headers, passkeys, outbound allowlist
└── presentation/components/
    ├── screens/               # One component per screen
    └── shell/                 # Header, navigation, session, Security Context panel
tests/unit/                    # Mirrors src/
```

Dependencies point inwards: presentation and infrastructure → application → domain.

## Rules

- The app holds no risk calculation, policy value or threshold. They come from the BFF.
- Money and prices are decimal strings on the wire and `Decimal` in code, never floats.
- Nothing is kept in browser storage: no session, loan, price or layout. No token ever reaches the browser.
- A new screen goes in the spec's screen register first, then in `src/application/shell/screenRegister.ts` with its
  navigation label, short code and view role.
- Tests name the spec scenario they cover (`SC-…`).

## Checks

```bash
npm run type-check && npm run lint && npm test && npm run build
```

## Git

- Branch `<type>.epic-<CODE>-<NNNN>.<milestone>`; PR doc at `docs/prs/<branch>.md`; squash merge to `main`.
- PR title and commits: `<type>(epic-<CODE>-<NNNN>): why, not what`.
