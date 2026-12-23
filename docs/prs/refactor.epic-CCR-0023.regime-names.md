# PR: refac(epic-CCR-0023): use the Stress and Severe Stress regime names

> Branch: `refactor.epic-CCR-0023.regime-names` · Spec: TSE PR #19 (Scenario & Regime Library v1.1.0) · BFF: crypto-credit-api-py PR #6

## Summary

Kingo retired the regime names `stress_95` and `stress_99` in favour of Stress and Severe Stress (2026-12-23). The
app now uses:

- the regime override values `STRESS` and `SEVERE_STRESS`;
- the regime band keys `stress` and `severe_stress` on Screen F;
- the header label "STRESS" or "SEVERE STRESS", with a space instead of a hyphen.

There is no other change in behaviour.

## Checks

- [x] `npx tsc --noEmit`; `npx eslint .`: 0 errors, the same 42 warnings as before
- [x] `npx jest`: 698 passed

## Risk / rollback

Wire change: merge together with BFF PR #6. Revert both to roll back.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01RPZmHi6H8r5csXiB5JL4Qv
