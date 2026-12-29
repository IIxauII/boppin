#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

# actionlint turns its shell checks off without a word when it finds no shellcheck.
command -v shellcheck > /dev/null || { echo "shellcheck is not on PATH: run 'mise run lint-workflows'" >&2; exit 1; }

files() { git ls-files -z --cached --others --exclude-standard "$@"; }

failed=0
actionlint || failed=1

# actionlint reads only workflows, so it gets each composite action as one, line for line so a finding names the
# action's own: the trigger takes the place of the first two lines, which have to be the name and the description.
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
# What is wrong only in an action passes: a script with no `shell`, or `secrets`, which an action can't read.
while IFS= read -r -d '' action; do
  as_workflow "$action" | actionlint -stdin-filename "$action" - || failed=1
done < <(files '*/action.yml' '*/action.yaml')

shell_scripts=()
while IFS= read -r -d '' script; do
  shell_scripts+=("$script")
done < <(files '*.sh')
if [ "${#shell_scripts[@]}" -gt 0 ]; then
  shellcheck "${shell_scripts[@]}" || failed=1
fi

exit "$failed"
