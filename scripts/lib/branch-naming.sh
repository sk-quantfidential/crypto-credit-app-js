#!/bin/bash
# Shared branch-naming rules for pre-push-hook.sh, validate-all.sh,
# create-pr.sh and .github/workflows/pr-checks.yml. Source it; don't run it.
#
# Canonical (dot) form:  type.epic-XXX-9999.scope
#   e.g. chore.epic-TSE-9000.cleanup_security_docs_and_prs
# Legacy (slash) form, still accepted for older branches:
#   type/epic-XXX-9999-scope
#
# PR doc: docs/prs/<branch-name>.md, with any "/" replaced by "-".

BRANCH_TYPES="feature|fix|docs|style|refactor|test|chore|ci|security|spike"
BRANCH_FORMAT_HELP="type.epic-XXX-9999.scope (e.g. feature.epic-CCR-0002.canonical-frontend)"

# parse_branch_name <branch>
# Returns 0 if the name is valid and sets BRANCH_TYPE, EPIC_INFO, BRANCH_SCOPE.
parse_branch_name() {
  local branch="$1"
  local dot_re="^(${BRANCH_TYPES})\.(epic-[A-Z]{2,4}-[0-9]{4})\.(.+)$"
  local slash_re="^(${BRANCH_TYPES})/(epic-[A-Z]{2,4}-[0-9]{4})-(.+)$"

  BRANCH_TYPE=""
  EPIC_INFO=""
  BRANCH_SCOPE=""

  if [[ "$branch" =~ $dot_re ]] || [[ "$branch" =~ $slash_re ]]; then
    BRANCH_TYPE="${BASH_REMATCH[1]}"
    EPIC_INFO="${BASH_REMATCH[2]}"
    BRANCH_SCOPE="${BASH_REMATCH[3]}"
    return 0
  fi
  return 1
}

# pr_doc_path <branch>
pr_doc_path() {
  echo "docs/prs/${1//\//-}.md"
}

# pr_prefix_for_type <branch-type>
pr_prefix_for_type() {
  case "$1" in
    feature) echo "feat" ;;
    refactor) echo "refac" ;;
    security) echo "sec" ;;
    *) echo "$1" ;;
  esac
}

# pr_description_from_scope <scope>
pr_description_from_scope() {
  echo "$1" | tr '_-' '  '
}
