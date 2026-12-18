#!/usr/bin/env bash
# Bash alone: the Live workflow's job sets up no Node.
set -euo pipefail

title="$1"
shift
tools="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
seconds="$(< "$tools/gradle-again-seconds.txt")"

cd "$tools/../android"
# Maven Central has turned a runner's downloads away with 429 Too Many Requests for minutes at a time.
for try in 1 2; do
  ./gradlew assembleDebug assembleDebugAndroidTest "$@" && exit 0
  echo "::warning title=$title::Build $try of 3 failed; trying again in $seconds seconds"
  sleep "$seconds"
done
./gradlew assembleDebug assembleDebugAndroidTest "$@"
