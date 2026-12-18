#!/usr/bin/env bash
# usage: .github/app-affected.sh <ios|android> <base> <head>
# Whether the commits between two revisions change a boppin app or what its jobs read: `true` or `false`, for
# the `affected` steps of the app's Build, Screens, Devices and (Android) Recordings workflows. The files that
# decided go to stderr, into the run's log.
#
# By path, not by mise's graph (owner's decision, 10 Dec 2026). A library reaches a boppin app two ways: as
# files a script writes into the app's folder (the texts files, the marks, the icon, the look, the boppin link
# addresses), which the Checks workflow fails while they are stale, and as the saved answers and rule cases the
# app's tests read. By the graph, an Android text or an edit to an Android workflow started the iOS jobs too, on
# the Mac runners every PR's iOS Build waits for.
#
# Needs only bash and git: the `affected` jobs install nothing.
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

# What starts the app's jobs. A file its workflows start reading goes here.
reads=(
  "^$app/"
  # The saved answers and rule cases its unit tests read, and its UI tests through the stand-in.
  "^libs/[^/]+/(answers|cases)/"
  # What its Screens and Devices runs run beside the app.
  "^tools/(stand-in|compare)/"
  "^tools/(json|plan-screens|screens-plan|stderr)\.ts$"
  # Its workflows, the actions they share with the other app's, and what they all run with.
  "^\.github/workflows/$app-"
  "^\.github/actions/"
  "^\.github/app-affected\.sh$"
  "^mise\.(toml|lock)$"
)
# boppin.de's claim file for the iOS boppin app: a unit test holds the Claimed links rule against it.
[ "$app" != ios ] || reads+=("^website/public/\.well-known/apple-app-site-association$")
# What builds its UI tests, and what runs them in Screens and Devices, a failed one once more.
[ "$app" != android ] || reads+=("^tools/(android-debug-build\.sh|gradle-again-seconds\.txt|(android-ui-tests|second-try|ui-test-failures)\.ts)$")

# Without rename detection, which lists a moved file under its new path alone: one moved out of the app's
# folder would decide nothing.
every="$(git diff --no-renames --name-only "$base" "$head")"
# Markdown starts nothing, as for mise (`[monorepo].affected_ignore` in the root mise.toml), but in a folder of
# the app, where it ships.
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
