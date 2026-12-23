# PR: fix(epic-TSE-9000): lift es-toolkit to 1.54.0, because GHSA-mc5p-3gj7-h877 fails the audit and osv gates

> Branch: `fix.epic-TSE-9000.es-toolkit-advisory`

## Summary

A new high-severity advisory, GHSA-mc5p-3gj7-h877 (CVSS 8.1, template injection in `es-toolkit` `compat`), fails
the `audit` and `osv` checks. `es-toolkit` 1.39.10 comes in through `recharts` 3.11.3, whose range `^1.39.3` allows the
latest release, 1.54.0. Only package-lock.json changes. The app does not call `es-toolkit` itself.

## Checks

- [x] `npm audit --audit-level=high`: no high findings (19 moderate remain, as before)
- [x] `npx tsc --noEmit`, `npx jest` (698 passed), `npx next build`

## Risk / rollback

Lockfile only. Revert to roll back.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01RPZmHi6H8r5csXiB5JL4Qv
