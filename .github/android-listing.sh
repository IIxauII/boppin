#!/usr/bin/env bash
set -euo pipefail

listing="$1"

[ ! -e "$listing" ] || { echo "::error::$listing is already there"; exit 1; }
cp -R android/fastlane/metadata/android "$listing"
locales=()
for texts in "$listing"/*/; do locales+=("$(basename "$texts")"); done
screenshots="$(mktemp -d)"
trap 'rm -rf "$screenshots"' EXIT
from="$(bash .github/listing-images.sh google-play "$screenshots/set" "${locales[@]}")"
for locale in "${locales[@]}"; do
  texts="$listing/$locale"
  for image in icon.png featureGraphic.png; do
    [ -f "$texts/images/$image" ] || { echo "::error::android/fastlane/metadata/android/$locale/images/ has no $image"; exit 1; }
  done
  mkdir -p "$texts/images/phoneScreenshots"
  cp "$screenshots/set/$locale"/*.png "$texts/images/phoneScreenshots/"
done
echo "The listing: texts, release note, icon and feature graphic from \`android/fastlane/metadata/android/\`, screenshots from \`$from/\` on the screenshots branch."
