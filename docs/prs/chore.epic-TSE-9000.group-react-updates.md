# PR: chore(epic-TSE-9000): update the React packages in one Dependabot PR, because react and react-dom must match

> Branch: `chore.epic-TSE-9000.group-react-updates`

## Summary

**What**: Adds a `react` group to the npm section of `.github/dependabot.yml`, covering `react`, `react-dom`,
`@types/react` and `@types/react-dom`.

**Why**: Dependabot raised `react` without `react-dom` in #58. React requires the two versions to match exactly, so the
unit tests failed and #62 had to fix it by hand.

**Impact**: Routine updates to these four packages arrive in one PR. Other packages are unaffected.

## Epic/Milestone Reference

**Epic**: epic-TSE-9000
**Related PRs**: #58, #62

## Type of Change

- [x] CI/CD or tooling change

## Files Changed

- `.github/dependabot.yml`: the new group

## Quality Assurance

- [x] The file parses as YAML. No application code or dependencies change, so the app tests were not run locally.
- [ ] Dependabot validates the group itself when it next runs on `main`.

## Notes

The group covers scheduled version updates. A security update can still raise one React package alone, because
Dependabot raises only the vulnerable package; the unit tests would catch that.

## Breaking Changes

**Breaking**: No

## Deployment Notes

Nothing to deploy. Revert to roll back.
