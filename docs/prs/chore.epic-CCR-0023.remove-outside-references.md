# Remove another organisation's documents and name

**Epic:** epic-CCR-0023

## What and why

The security plugin carried two documents comparing this repo with another organisation's deployment, including its
security gaps. They do not belong here. Older text also named that organisation as this app's owner and code reviewer.

## Changes

- Delete the two comparison documents from `.claude/plugins/security-audit/docs/`.
- Set the plugin's organisation name, and the reviewers named in its notes, to `sk-quantfidential`.
- Remove the organisation's name from the plugin notes, two workflow comments, three old PR documents and the
  security review.

No app code changes. The text is still in Git history.

## Checks

- No file in the repo names the organisation.
- `plugin.json` still parses. The workflow changes are comments only.
