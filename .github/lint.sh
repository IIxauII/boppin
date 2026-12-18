#!/usr/bin/env bash
# usage: .github/lint.sh
# actionlint on the workflows and the composite actions, with shellcheck on their scripts, then shellcheck on the
# repo's shell files, but android/gradlew, which is Gradle's. `mise run lint-workflows` runs it with both tools on PATH.
set -euo pipefail

cd "$(dirname "$0")/.."

# actionlint turns its shell checks off without a word when it finds no shellcheck.
command -v shellcheck > /dev/null || { echo "shellcheck is not on PATH: run 'mise run lint-workflows'" >&2; exit 1; }

# The files git tracks, and new ones not added yet.
files() { git ls-files --cached --others --exclude-standard "$@"; }

failed=0
actionlint || failed=1

# actionlint reads workflows only, so it gets each composite action as one: the action's inputs as a hand-started
# workflow's, its steps as a job's. Each line stays on its line, so a finding names the action's own. The action's
# first two lines, its name and description, make room for the trigger. What is wrong only in an action passes: a script
# with no `shell`, or `secrets`, which an action can't read.
as_workflow() {
  awk '
    NR == 1 { print "on:"; next }
    NR == 2 { print "  workflow_dispatch:"; next }
    /^[a-z]/ { section = $1 }
    section == "inputs:" { print "    " $0; next }
    $0 == "runs:" { print "jobs:"; next }
    $0 == "  using: composite" { print "  composite:"; next }
    section == "runs:" { print "  " $0; next }
    { print "" }
    END { print "    runs-on: ubuntu-latest" }
  ' "$1"
}
while IFS= read -r action; do
  as_workflow "$action" | actionlint -stdin-filename "$action" - || failed=1
done <<< "$(files '*/action.yml' '*/action.yaml')"

files '*.sh' | xargs shellcheck || failed=1

exit "$failed"
