#!/usr/bin/env bash
# By path, not by mise's graph: by the graph, an Android text or an edit to an Android workflow starts the iOS jobs too,
# on the Mac runners every PR's iOS Build waits for.
set -euo pipefail

app="${1-}"
case "$app" in
  ios | android) ;;
  *)
    echo "usage: .github/app-affected.sh <ios|android> <base> <head>" >&2
    exit 2
    ;;
esac
base="$2"
head="$3"

# A file the app's workflows start reading has to be added here.
reads=(
  "^$app/"
  "^libs/[^/]+/(answers|cases)/"
  "^tools/(stand-in|compare)/"
  "^tools/(json|plan-screens|screens-plan|stderr)\.ts$"
  "^\.github/workflows/$app-"
  "^\.github/actions/"
  "^\.github/app-affected\.sh$"
  "^mise\.(toml|lock)$"
)
# An iOS unit test holds the Claimed links rule against this file.
[ "$app" != ios ] || reads+=("^website/public/\.well-known/apple-app-site-association$")
[ "$app" != ios ] || reads+=("^tools/ios-ui-shard(-args|s)\.ts$")
[ "$app" != android ] || reads+=("^tools/(android-debug-build\.sh|gradle-again-seconds\.txt|(android-ui-tests|second-try|ui-test-failures)\.ts)$")

# Rename detection lists a moved file under its new path alone, so one moved out of the app's folder would go unseen.
every="$(git -c core.quotePath=false diff --no-renames --name-only "$base" "$head")"
# Markdown starts nothing, except in a folder of the app, where it ships.
changed="$(grep -v -E '\.md$' <<< "$every" || true)
$(grep -E "^$app/[^/]+/.*\.md$" <<< "$every" || true)"

pattern="$(
  IFS='|'
  echo "${reads[*]}"
)"
if decided="$(grep -E "$pattern" <<< "$changed")"; then
  {
    echo "$app is affected by:"
    echo "$decided"
  } >&2
  echo true
else
  echo "$app is not affected: none of the changed files matches $pattern" >&2
  echo false
fi
