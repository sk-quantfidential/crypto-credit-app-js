#!/bin/bash
# Behaviour tests for the markdown check in scripts/validate-all.sh.
# A stand-in markdownlint on PATH lets us control its output and exit code.
# Run: bash scripts/tests/test-validate-all-markdown.sh

set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
FAKE_BIN="$(mktemp -d)"
trap 'rm -rf "$FAKE_BIN"' EXIT

FAILURES=0
PASSES=0

# make_fake_markdownlint <exit-code> <output>
make_fake_markdownlint() {
  cat > "$FAKE_BIN/markdownlint" <<EOF
#!/bin/bash
echo "$2"
exit $1
EOF
  chmod +x "$FAKE_BIN/markdownlint"
}

run_validate() {
  (cd "$ROOT" && PATH="$FAKE_BIN:$PATH" bash scripts/validate-all.sh 2>&1 | sed 's/\x1b\[[0-9;]*m//g')
}

assert_contains() {
  local name="$1" needle="$2" haystack="$3"
  if [[ "$haystack" == *"$needle"* ]]; then
    PASSES=$((PASSES + 1))
  else
    FAILURES=$((FAILURES + 1))
    echo "FAIL: $name (missing: '$needle')"
  fi
}

assert_not_contains() {
  local name="$1" needle="$2" haystack="$3"
  if [[ "$haystack" != *"$needle"* ]]; then
    PASSES=$((PASSES + 1))
  else
    FAILURES=$((FAILURES + 1))
    echo "FAIL: $name (unexpected: '$needle')"
  fi
}

# Clean lint run that still prints a banner (markdownlint-cli2 always does)
make_fake_markdownlint 0 "markdownlint-cli2 v0.20.0 (markdownlint v0.40.0)
Summary: 0 error(s)"
OUT=$(run_validate)
assert_contains "clean lint with banner passes" "All markdown files valid" "$OUT"
assert_not_contains "clean lint with banner is not an error" "Markdown linting errors found" "$OUT"

# Lint run that finds problems
make_fake_markdownlint 1 "docs/x.md:1 error MD041/first-line-heading"
OUT=$(run_validate)
assert_contains "failing lint is reported" "Markdown linting errors found" "$OUT"
assert_contains "failing lint shows the linter output" "MD041/first-line-heading" "$OUT"

echo ""
echo "validate-all markdown: $PASSES passed, $FAILURES failed"
[[ $FAILURES -eq 0 ]]
