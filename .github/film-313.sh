#!/usr/bin/env bash
# FILMING for #313, removed before the PR is ready. `film-313.sh <phase> <test>...` films each of MotionTests' tests
# on the simulator $UDID names as $OUT/videos/<phase>-<test>.mp4, with the time the video started in .start and the
# test's marks in .marks, both in seconds since 1970.
set -uo pipefail

phase="$1"
shift
xctestrun="$(find "$RUNNER_TEMP/DerivedData/Build/Products" -name '*.xctestrun' | head -n 1)"
[ -n "$xctestrun" ] || { echo "::error::No .xctestrun in the products"; exit 1; }
xcrun simctl status_bar "$UDID" override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 \
  --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100 || true

failed=0
for test in "$@"; do
  name="$phase-$test"
  log="$RUNNER_TEMP/record-$name.log"
  xcrun simctl io "$UDID" recordVideo --codec=h264 --force "$OUT/videos/$name.mp4" > "$log" 2>&1 &
  recorder=$!
  for _ in $(seq 40); do
    grep -q "Recording started" "$log" && break
    sleep 0.25
  done
  perl -MTime::HiRes=time -e 'printf "%.3f\n", time' > "$OUT/videos/$name.start"
  TEST_RUNNER_PHASE="$phase" TEST_RUNNER_MARKS="$OUT/videos/$name.marks" \
    xcodebuild test-without-building \
    -xctestrun "$xctestrun" \
    -destination "id=$UDID" \
    -only-testing:"UITests/MotionTests/$test" \
    -test-timeouts-enabled YES \
    -default-test-execution-time-allowance 180 > "$OUT/xcodebuild-$name.log" 2>&1 || failed=1
  kill -INT "$recorder" || true
  wait "$recorder" || true
  tail -n 5 "$OUT/xcodebuild-$name.log"
done
xcrun simctl spawn "$UDID" log show --last 15m --style compact --predicate 'subsystem == "de.boppin"' > "$OUT/app-$phase.log" 2>&1 || true
cat "$OUT/app-$phase.log" | tail -n 40
ls -l "$OUT/videos"
exit "$failed"
