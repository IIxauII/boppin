#!/usr/bin/env bash
# usage: bash tools/android-debug-build.sh <title> [Gradle arguments]
# The Android Screens, Devices, Live and Recordings workflows' build of the boppin app and its UI tests, with the
# arguments. Up to three tries, tools/gradle-again-seconds.txt apart: Maven Central has turned a runner's downloads
# away with 429 Too Many Requests, for minutes at a time, where the Gradle cache didn't hold the libraries yet, as on a
# PR that adds one, or on main, which reads no PR's cache. <title> heads the warning that says a try failed.
#
# Bash alone: the Live workflow's job sets up no Node.
set -euo pipefail

title="$1"
shift
tools="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
seconds="$(< "$tools/gradle-again-seconds.txt")"

cd "$tools/../android"
for try in 1 2; do
  ./gradlew assembleDebug assembleDebugAndroidTest "$@" && exit 0
  echo "::warning title=$title::Build $try of 3 failed; trying again in $seconds seconds"
  sleep "$seconds"
done
./gradlew assembleDebug assembleDebugAndroidTest "$@"
