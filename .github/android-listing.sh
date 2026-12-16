#!/usr/bin/env bash
# usage: .github/android-listing.sh <folder>
# Play's listing as one folder fastlane reads, for the Android Release workflow's submission and the Android Listing
# workflow: the texts, the release note, the icon and the feature graphic from android/fastlane/metadata/android/, and
# the screenshots .github/listing-images.sh fetches, for the languages that have texts. Both run it before their job
# reads any secret or logs in to Google, so a listing that can't be had stops the run before anything is sent.
#
# Needs only bash and git, from the repository's root, with origin to fetch the screenshots branch from.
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
  shots=("$screenshots/set/$locale"/*.png)
  [ -f "${shots[0]}" ] || { echo "::error::$from/ on the screenshots branch has no images for $locale"; exit 1; }
  mkdir -p "$texts/images/phoneScreenshots"
  cp "${shots[@]}" "$texts/images/phoneScreenshots/"
done
echo "The listing: texts, release note, icon and feature graphic from \`android/fastlane/metadata/android/\`, screenshots from \`$from/\` on the screenshots branch."
