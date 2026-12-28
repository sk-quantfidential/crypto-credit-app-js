# Crypto Credit App

Browser app for monitoring and managing risk on crypto-backed loans. It shows data from its BFF,
[crypto-credit-api-py](https://github.com/sk-quantfidential/crypto-credit-api-py), and is built from the specs in
[trading-system-ecosystem-specs](https://github.com/sk-quantfidential/trading-system-ecosystem-specs/tree/main/specs/apps/crypto-credit).

## Screens

| Navigation | Screen | Route |
|------------|--------|-------|
| Portfolio Overview | Portfolio Securedness (Screen A) | `/portfolio` |
| Drawdown | Drawdown & LTV History (Screen F) | `/history` |
| LTV Limits & Exceptions | LTV Limits & Exceptions (Screen G) | `/margin` |

The navigation is on the left. **Arrange** moves it to the top, reorders it or hides screens; the layout lasts until the
page is reloaded.

The old demo pages were removed. The
[screen register](https://github.com/sk-quantfidential/trading-system-ecosystem-specs/blob/main/specs/apps/crypto-credit/app_shell_screen_register.md)
says which spec replaces each one.

## Run it

The whole stack, with sign-in, runs from
[crypto-credit-dev-env](https://github.com/sk-quantfidential/crypto-credit-dev-env). To run the app alone against a BFF:

```bash
npm install
CCR_APP_BFF_ORIGIN=http://localhost:8000 npm run dev
```

## Checks

```bash
npm run type-check && npm run lint && npm test && npm run build
```
