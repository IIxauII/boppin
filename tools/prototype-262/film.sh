#!/usr/bin/env bash
# PROTOTYPE for #262, never merged. One run of MotionTests on the simulator $UDID names:
# `film.sh <phase> <first scene>-<last scene>` films that phase's scenes whose numbers are in the range, into
# $OUT/videos, and saves the run's log and what the boppin app noted beside them. The workflow runs it once a step
# and saves $OUT after each: run 48420118910 filmed everything in one step, lost its runner and kept nothing.
set -uo pipefail

phase="$1"
scenes="$2"

xctestrun="$(find "$RUNNER_TEMP/DerivedData/Build/Products" -name '*.xctestrun' | head -n 1)"
[ -n "$xctestrun" ] || { echo "::error::No .xctestrun in the products"; exit 1; }

xcrun simctl status_bar "$UDID" override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 \
  --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100 || true

TEST_RUNNER_PHASE="$phase" TEST_RUNNER_SCENES="$scenes" TEST_RUNNER_STAND_IN="$STAND_IN" \
  xcodebuild test-without-building \
  -xctestrun "$xctestrun" \
  -destination "id=$UDID" \
  -only-testing:UITests/MotionTests \
  -test-timeouts-enabled YES \
  -default-test-execution-time-allowance 240 2>&1 | tee "$OUT/xcodebuild-$phase-$scenes.log"
status="${PIPESTATUS[0]}"

curl --silent --max-time 20 "$STAND_IN/prototype?stop=1" || true
xcrun simctl spawn "$UDID" log show --last 25m --style compact --predicate 'subsystem == "boppin.prototype"' \
  > "$OUT/app-$phase-$scenes.log" 2>&1 || true
ls -l "$OUT/videos"
grep -h "MOTION [a-z-]*: " "$OUT/xcodebuild-$phase-$scenes.log" | sort -u | tee -a "$GITHUB_STEP_SUMMARY" || true
exit "$status"
