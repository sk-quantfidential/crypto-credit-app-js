# ci(epic-CCR-0023): accept Claude project thread branch names

## Summary

Claude project threads work on branches named `claude/project-thread-<id>`. The name is given to the thread, so it
cannot follow the epic pattern, and the "Validate PR Title and Branch" check failed on it. Epic: epic-CCR-0023.

## What Changed

- `scripts/lib/branch-naming.sh`: `parse_branch_name` also accepts `claude/project-thread-<id>`, where the id is
  lower-case letters and digits. The whole name must match. The PR check, the pre-push hook, `validate-all.sh` and
  `create-pr.sh` all use this function, so no workflow file changes.
- `scripts/tests/test-branch-naming.sh`: accepted and rejected examples.
- `scripts/README.md`: one line on the new form.

The PR title rule does not change.

## Testing

- `bash scripts/tests/test-branch-naming.sh`: 47 passed, 0 failed.
- The branch and title steps of `pr-checks.yml` were run locally with good and bad names.

## Notes

`create-pr.sh` builds the title from the epic in the branch name, so on a Claude branch it still stops with "Could
not extract epic code".
