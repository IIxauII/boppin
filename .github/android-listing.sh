#!/usr/bin/env bash
# usage: .github/android-listing.sh <folder>
# Play's listing as one folder fastlane reads, for the Android Release workflow's submission and the Android Listing
# workflow: the texts, the release note, the icon and the feature graphic from android/fastlane/metadata/android/, and
# the screenshots from the commit tools/listing/images.txt names on the screenshots branch, for the languages that have
# texts. Both run it before their job reads any secret or logs in to Google, so a listing that can't be had stops the
# run before anything is sent.
#
# Needs only bash and git, from the repository's root, with origin to fetch the screenshots branch from.
set -euo pipefail

listing="$1"

images="$(tr -d '[:space:]' < tools/listing/images.txt)"
[[ "$images" =~ ^[0-9a-f]{40}$ ]] \
  || { echo "::error::tools/listing/images.txt names no commit: \"$images\""; exit 1; }
folder="listing/$images/google-play"
git fetch --quiet --no-tags --depth=1 origin screenshots:refs/remotes/origin/screenshots
screenshots="$(mktemp -d)"
trap 'rm -rf "$screenshots"' EXIT
git archive origin/screenshots "$folder" | tar -x -C "$screenshots" \
  || { echo "::error::The screenshots branch has no $folder/"; exit 1; }
[ ! -e "$listing" ] || { echo "::error::$listing is already there"; exit 1; }
cp -R android/fastlane/metadata/android "$listing"
# Every language of the listing's texts has images: Play would keep the old ones of a missing language.
for texts in "$listing"/*/; do
  locale="$(basename "$texts")"
  for image in icon.png featureGraphic.png; do
    [ -f "$texts/images/$image" ] || { echo "::error::android/fastlane/metadata/android/$locale/images/ has no $image"; exit 1; }
  done
  shots=("$screenshots/$folder/$locale"/*.png)
  [ -f "${shots[0]}" ] || { echo "::error::$folder/ on the screenshots branch has no images for $locale"; exit 1; }
  mkdir -p "$texts/images/phoneScreenshots"
  cp "${shots[@]}" "$texts/images/phoneScreenshots/"
done
echo "The listing: texts, release note, icon and feature graphic from \`android/fastlane/metadata/android/\`, screenshots from \`$folder/\` on the screenshots branch."
