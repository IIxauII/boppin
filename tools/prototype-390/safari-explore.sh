#!/usr/bin/env bash
# PROTOTYPE for #390, never merged. First look at what a Mac runner's Safari needs for a throwaway extension, and which
# https links an app on the Mac takes.
out=$1; mkdir -p "$out"
look() { screencapture -x "$out/$1.png"; "$RUNNER_TEMP/ax" dump Safari > "$out/$1.txt" 2>&1; }
sw_vers; csrutil status
/usr/libexec/PlistBuddy -c "Print rights" /System/Library/Security/authorization.plist | grep -iE "safari|webdriver" 
for right in $(/usr/libexec/PlistBuddy -c "Print rights" /System/Library/Security/authorization.plist | grep -oiE "com\.apple\.safari[a-z.-]*" | sort -u); do sudo security authorizationdb write "$right" allow; done
(sudo swcutil show 2>&1 | grep -E "App ID|Domain|User Approval|Site/Fmwk|Service" | head -300) > "$out/swcutil.txt"
grep -B4 -A4 -iE "music.apple|maps.apple" "$out/swcutil.txt" | head -60
defaults write com.apple.Safari IncludeDevelopMenu -bool true
defaults write com.apple.Safari.SandboxBroker ShowDevelopMenu -bool true
defaults write com.apple.Safari WebKitDeveloperExtrasEnabledPreferenceKey -bool true
open -a Safari "https://open.sender.test/track/1?c=explore"; sleep 12; look 1-safari
osascript -e 'tell application "System Events" to tell process "Safari" to get name of every menu bar item of menu bar 1'
osascript -e 'tell application "System Events" to keystroke "," using command down'; sleep 4; look 2-settings
"$RUNNER_TEMP/ax" press Safari '^Developer$'; sleep 3; look 3-developer
"$RUNNER_TEMP/ax" press Safari '(?i)allow unsigned extensions'; sleep 4; look 4-unsigned
"$RUNNER_TEMP/ax" press Safari '(?i)add temporary extension'; sleep 4; look 5-temporary
osascript -e 'tell application "System Events" to keystroke "G" using {command down, shift down}'; sleep 2
osascript -e "tell application \"System Events\" to keystroke \"$RUNNER_TEMP/extension-safari\""; sleep 2; look 6-folder-typed
osascript -e 'tell application "System Events" to key code 36'; sleep 2; look 7-folder
osascript -e 'tell application "System Events" to key code 36'; sleep 4; look 8-added
"$RUNNER_TEMP/ax" press Safari '^Extensions$'; sleep 3; look 9-extensions
# Where the Mac sends a music app's https link by itself.
for link in "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421" "https://maps.apple.com/?q=Berlin"; do
  open "$link"; sleep 10; n=$((n + 1)); look "a-opened-by-the-mac-$n"; "$RUNNER_TEMP/ax" front; pgrep -xl "Music|Maps"
done
exit 0
