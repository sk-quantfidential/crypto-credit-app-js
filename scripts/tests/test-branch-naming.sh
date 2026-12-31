#!/bin/bash
# Behaviour tests for scripts/lib/branch-naming.sh
# Run: bash scripts/tests/test-branch-naming.sh

set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# shellcheck source=../lib/branch-naming.sh
source "$ROOT/scripts/lib/branch-naming.sh"

FAILURES=0
PASSES=0

assert_eq() {
  local name="$1" expected="$2" actual="$3"
  if [[ "$expected" == "$actual" ]]; then
    PASSES=$((PASSES + 1))
  else
    FAILURES=$((FAILURES + 1))
    echo "FAIL: $name"
    echo "  expected: '$expected'"
    echo "  actual:   '$actual'"
  fi
}

assert_valid() {
  local branch="$1" type="$2" epic="$3" scope="$4"
  if parse_branch_name "$branch"; then
    assert_eq "type of $branch" "$type" "$BRANCH_TYPE"
    assert_eq "epic of $branch" "$epic" "$EPIC_INFO"
    assert_eq "scope of $branch" "$scope" "$BRANCH_SCOPE"
  else
    FAILURES=$((FAILURES + 1))
    echo "FAIL: expected '$branch' to be accepted"
  fi
}

assert_invalid() {
  local branch="$1"
  if parse_branch_name "$branch"; then
    FAILURES=$((FAILURES + 1))
    echo "FAIL: expected '$branch' to be rejected"
  else
    PASSES=$((PASSES + 1))
  fi
}

# --- Dot form (canonical) is accepted -------------------------------------
assert_valid "chore.epic-TSE-9000.cleanup_security_docs_and_prs" chore epic-TSE-9000 cleanup_security_docs_and_prs
assert_valid "feature.epic-CCR-0002.canonical-frontend-demo" feature epic-CCR-0002 canonical-frontend-demo
assert_valid "refactor.epic-TSE-0004.clean-architecture" refactor epic-TSE-0004 clean-architecture
assert_valid "security.epic-TSE-0002.phase-6-dast" security epic-TSE-0002 phase-6-dast

# --- Legacy slash form is still accepted ----------------------------------
assert_valid "security/epic-TSE-0002-phase-3-secrets" security epic-TSE-0002 phase-3-secrets
assert_valid "feature/epic-CCR-0001-dev-environment" feature epic-CCR-0001 dev-environment

# --- Claude project threads are accepted, with no type or epic -------------
assert_valid "claude/project-thread-hkw94y" "" "" ""
assert_valid "claude/project-thread-abcdef" "" "" ""

# --- Malformed names are rejected -----------------------------------------
assert_invalid "chore-epic-TSE-9000-cleanup-security-docs-and-prs"
assert_invalid "chore.cleanup"
assert_invalid "main"
assert_invalid "dependabot/npm_and_yarn/next-16.0.7"
assert_invalid "wibble.epic-TSE-0001.scope"
assert_invalid "feature.epic-tse-0001.scope"
assert_invalid "feature.epic-TSE-001.scope"
assert_invalid "feature.epic-TSE-0001."
assert_invalid "feature/epic-TSE-0001.scope"
assert_invalid "claude/project-thread-"
assert_invalid "claude/project-thread-ABC123"
assert_invalid "claude/project-thread-abc123-extra"
assert_invalid "claude/project-thread-abc123/extra"
assert_invalid "claude/other-abc123"
assert_invalid "x-claude/project-thread-abc123"

# --- PR doc path is the branch name, with any slash turned into a dash -----
assert_eq "dot-form PR doc" "docs/prs/chore.epic-TSE-9000.cleanup_security_docs_and_prs.md" \
  "$(pr_doc_path "chore.epic-TSE-9000.cleanup_security_docs_and_prs")"
assert_eq "slash-form PR doc" "docs/prs/security-epic-TSE-0002-phase-3-secrets.md" \
  "$(pr_doc_path "security/epic-TSE-0002-phase-3-secrets")"

# --- Branch type maps to the PR title prefix -------------------------------
assert_eq "feature prefix" "feat" "$(pr_prefix_for_type feature)"
assert_eq "refactor prefix" "refac" "$(pr_prefix_for_type refactor)"
assert_eq "security prefix" "sec" "$(pr_prefix_for_type security)"
assert_eq "chore prefix" "chore" "$(pr_prefix_for_type chore)"

# --- Scope becomes a readable PR title description -------------------------
assert_eq "snake_case description" "cleanup security docs and prs" \
  "$(pr_description_from_scope cleanup_security_docs_and_prs)"
assert_eq "kebab-case description" "canonical frontend demo" \
  "$(pr_description_from_scope canonical-frontend-demo)"

echo ""
echo "branch-naming: $PASSES passed, $FAILURES failed"
[[ $FAILURES -eq 0 ]]
