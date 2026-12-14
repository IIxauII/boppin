#!/usr/bin/env bash
# PROTOTYPE for #386, never merged: what both of the workflow's jobs do once the products are in
# $RUNNER_TEMP/DerivedData. Boots a simulator of iOS $MAJOR, installs the stand-in music app, runs the tests in $ONLY
# and halves the pictures. The tests are stopped $BUDGET seconds into this script: a run that reached the job's 20
# minutes saved nothing at all.
set -euo pipefail

took() { echo "$SECONDS s: $1" | tee -a "$OUT/timing.txt"; }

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

# As iOS Screens boots its simulator: without the background services ios/simulator-services-off.txt names, which
# index, sync and draw on the runner's three cores. But for the ones an intent, a control, a shortcut, Maps or a
# search may need, which stay on here.
kept='chronod|linkd|liveactivitiesd|siri|assistant|intelligence|generativeexperiencesd|model|mlhostd|mlruntimed|mobileassetd|triald|searchd|searchtoold|spotlight|suggestd|proactive|parsec|Maps|maps|navd|geo|textunderstandingd|naturallanguaged|knowledgeconstructiond'
# SERVICES=on keeps every one of them on, to see whether a screen that stood empty is empty for want of one.
[ "${SERVICES:-off}" != on ] || kept='.'
store="/private/var/tmp/com.apple.CoreSimulator.SimDevice.$udid"
mkdir -p "$store"
chmod 700 "$store"
{
  echo '<?xml version="1.0" encoding="UTF-8"?>'
  echo '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
  echo '<plist version="1.0">'
  echo '<dict>'
  { grep -v -E "$kept" ios/simulator-services-off.txt || true; } | while read -r label; do
    [ -z "$label" ] || printf '\t<key>%s</key>\n\t<true/>\n' "$label"
  done
  echo '</dict>'
  echo '</plist>'
} > "$store/disabled.plist"
plutil -lint "$store/disabled.plist"
grep -v -E "$kept" ios/simulator-services-off.txt > "$OUT/services-off.txt" || true
grep -E "$kept" ios/simulator-services-off.txt > "$OUT/services-kept-on.txt"

xcrun simctl boot "$udid"
xcrun simctl bootstatus "$udid" -b > /dev/null
took "the simulator has booted"
xcrun simctl status_bar "$udid" override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 \
  --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100
xcrun simctl ui "$udid" appearance light
echo "On the $DEVICE, $runtime." | tee -a "$GITHUB_STEP_SUMMARY"

app="$(find "$RUNNER_TEMP/DerivedData/Build/Products" -name StandInMusic.app -type d | head -n 1)"
[ -n "$app" ] || { echo "::error::No StandInMusic.app in the products"; exit 1; }
xcrun simctl install "$udid" "$app"
# Maps is the installed app that takes an https link: without this its first launch asks for the location.
perl -e 'alarm 20; exec @ARGV' xcrun simctl privacy "$udid" grant location com.apple.Maps || true
xcrun simctl listapps "$udid" | grep -E 'CFBundleIdentifier' | sort > "$OUT/apps.txt" || true
took "the stand-in music app is installed"

xctestrun="$(find "$RUNNER_TEMP/DerivedData/Build/Products" -name '*.xctestrun' | head -n 1)"
[ -n "$xctestrun" ] || { echo "::error::No .xctestrun in the products"; exit 1; }
chosen=()
for test in $ONLY; do
  chosen+=("-only-testing:UITests/PrototypeWaysIn/$test")
done

# Everything the simulator logs while the tests run: the seconds a test names are cut out of it below.
xcrun simctl spawn "$udid" log stream --style compact > "$RUNNER_TEMP/system-log.txt" 2>&1 &
stream=$!

video=""
if [ "${VIDEO:-no}" = yes ]; then
  xcrun simctl io "$udid" recordVideo --codec=h264 --force "$OUT/screen.mov" > "$OUT/video.log" 2>&1 &
  video=$!
fi

TEST_RUNNER_PROTOTYPE=YES TEST_RUNNER_OUT="$OUT" \
  xcodebuild test-without-building \
  -xctestrun "$xctestrun" \
  -destination "id=$udid" \
  "${chosen[@]}" \
  -test-timeouts-enabled YES \
  -default-test-execution-time-allowance 300 \
  -maximum-test-execution-time-allowance 300 \
  -resultBundlePath "$RUNNER_TEMP/Prototype.xcresult" > "$OUT/xcodebuild.log" 2>&1 &
tests=$!
status=0
while kill -0 "$tests" 2>/dev/null; do
  if [ "$SECONDS" -ge "${BUDGET:-780}" ]; then
    took "the tests are stopped: out of time"
    echo "::warning title=Prototype::The tests were stopped ${BUDGET:-780} s into the step, before the job's 20 minutes"
    kill -INT "$tests" 2>/dev/null || true
    sleep 5
    kill -9 "$tests" 2>/dev/null || true
    status=124
    break
  fi
  sleep 5
done
[ "$status" -ne 0 ] || wait "$tests" || status=$?
took "the tests have ended with $status"
grep -E "Test Case|error:|Executed|TEST " "$OUT/xcodebuild.log" | tail -60 || true

kill "$stream" 2>/dev/null || true
pkill -f "log stream" 2>/dev/null || true
if [ -n "$video" ]; then
  kill -INT "$video" 2>/dev/null || true
  sleep 10
  kill -9 "$video" 2>/dev/null || true
fi
# Of the system's log: what it says of the clipboard, of opening links and of the intents, and the named moments.
mkdir -p "$OUT/moments"
grep -E 'pasted\[|standin-music|OpenURLIntent|Proto(Dynamic|Background|SendOn)Intent|continueInForeground' "$RUNNER_TEMP/system-log.txt" \
  | grep -v -E 'xpc:connection|containermanager|runningboard:' | tail -n 4000 | cut -c1-500 > "$OUT/system-log.txt" || true
if [ -s "$OUT/windows.txt" ]; then
  # One pass for every moment: a pass per moment took 30 s each. Without the processes that fill the log with
  # nothing a test did.
  awk -F'\t' -v out="$OUT/moments" '
    NR == FNR { name[NR] = $1; from[NR] = $2; to[NR] = $3; n = NR; next }
    / (apsd|amsengagementd|trustd|cfprefsd|financed|dasd)\[|xpc:connection|containermanager/ { next }
    { at = substr($0, 1, 23)
      for (i = 1; i <= n; i++) if (at >= from[i] && at <= to[i] && count[i]++ < 12000) print substr($0, 1, 500) > (out "/" name[i] ".txt") }
  ' "$OUT/windows.txt" "$RUNNER_TEMP/system-log.txt" || true
fi
wc -l "$RUNNER_TEMP/system-log.txt" "$OUT"/moments/*.txt 2>/dev/null | tail -n 40 || true
took "the system's log is cut"

# Half size: a picture is for looking at, and some two hundred of them are the artifact.
find "$OUT/looked-at" -name '*.png' -print0 | xargs -0 -n 1 sips -Z 1311 > /dev/null 2>&1 || true
took "the pictures are halved"
ls "$OUT/looked-at" | wc -l
tail -n 150 "$OUT/notes.jsonl" 2>/dev/null || true
exit "$status"
