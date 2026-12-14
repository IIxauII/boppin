#!/usr/bin/env bash
# PROTOTYPE for #386, never merged: what both of the workflow's jobs do once the products are in
# $RUNNER_TEMP/DerivedData. Boots a simulator of iOS $MAJOR with every background service on (the intents, Shortcuts
# and Control Center need them), installs the stand-in music app, records the screen, runs the tests in $ONLY and
# halves the pictures.
set -euo pipefail

xcodebuild -version | tee "$OUT/xcode.txt"
xcrun simctl list runtimes -j > "$RUNNER_TEMP/runtimes.json"
runtime="$(jq -r --arg device "$DEVICE" --arg major "$MAJOR" \
  '[.runtimes[] | select(.platform == "iOS" and (.version | startswith($major)) and .isAvailable and any(.supportedDeviceTypes[]?; .name == $device))]
   | sort_by(.version | split(".") | map(tonumber)) | last | .identifier // empty' \
  "$RUNNER_TEMP/runtimes.json")"
[ -n "$runtime" ] || { echo "::error::No iOS $MAJOR simulator for the $DEVICE on this runner"; xcrun simctl list runtimes; exit 1; }
jq -r '.runtimes[] | select(.platform == "iOS") | "\(.name) \(.buildversion) available=\(.isAvailable)"' "$RUNNER_TEMP/runtimes.json" | tee "$OUT/runtimes.txt"
echo "$runtime" | tee "$OUT/runtime.txt"
udid="$(xcrun simctl create boppin-prototype "$DEVICE" "$runtime")"
xcrun simctl boot "$udid"
xcrun simctl bootstatus "$udid" -b
xcrun simctl status_bar "$udid" override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 \
  --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100
xcrun simctl ui "$udid" appearance light
echo "On the $DEVICE, $runtime." | tee -a "$GITHUB_STEP_SUMMARY"

app="$(find "$RUNNER_TEMP/DerivedData/Build/Products" -name StandInMusic.app -type d | head -n 1)"
[ -n "$app" ] || { echo "::error::No StandInMusic.app in the products"; exit 1; }
xcrun simctl install "$udid" "$app"
xcrun simctl listapps "$udid" | grep -E 'CFBundleIdentifier' | sort > "$OUT/apps.txt" || true

xctestrun="$(find "$RUNNER_TEMP/DerivedData/Build/Products" -name '*.xctestrun' | head -n 1)"
[ -n "$xctestrun" ] || { echo "::error::No .xctestrun in the products"; exit 1; }
chosen=()
for test in $ONLY; do
  chosen+=("-only-testing:UITests/PrototypeWaysIn/$test")
done

xcrun simctl io "$udid" recordVideo --codec=h264 --force "$OUT/screen.mov" > "$OUT/video.log" 2>&1 &
video=$!

status=0
TEST_RUNNER_PROTOTYPE=YES TEST_RUNNER_OUT="$OUT" \
  xcodebuild test-without-building \
  -xctestrun "$xctestrun" \
  -destination "id=$udid" \
  "${chosen[@]}" \
  -test-timeouts-enabled YES \
  -default-test-execution-time-allowance 480 \
  -maximum-test-execution-time-allowance 480 \
  -resultBundlePath "$RUNNER_TEMP/Prototype.xcresult" > "$OUT/xcodebuild.log" 2>&1 || status=$?
grep -E "Test Case|error:|Executed|TEST " "$OUT/xcodebuild.log" | tail -60 || true

kill -INT "$video" 2>/dev/null || true
wait "$video" 2>/dev/null || true

# Half size: a picture is for looking at, and some two hundred of them are the artifact.
find "$OUT/looked-at" -name '*.png' -print0 | xargs -0 -n 50 sips -Z 1311 > /dev/null 2>&1 || true
ls "$OUT/looked-at" | wc -l
cat "$OUT/notes.jsonl" 2>/dev/null | tail -150 || true
exit "$status"
