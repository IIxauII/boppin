#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "usage: .github/listing-images.sh <app-store|google-play> <folder> <locale>..." >&2
  exit 2
}
store="${1-}"
folder="${2-}"
case "$store" in
  app-store | google-play) ;;
  *) usage ;;
esac
[ -n "$folder" ] || usage
shift 2

images="$(tr -d '[:space:]' < tools/listing/images.txt)"
[[ "$images" =~ ^[0-9a-f]{40}$ ]] \
  || { echo "::error::tools/listing/images.txt names no commit: \"$images\"" >&2; exit 1; }
from="listing/$images/$store"
git fetch --quiet --no-tags --depth=1 origin screenshots:refs/remotes/origin/screenshots
archive="$(mktemp -d)"
trap 'rm -rf "$archive"' EXIT
git archive origin/screenshots "$from" | tar -x -C "$archive" \
  || { echo "::error::The screenshots branch has no $from/" >&2; exit 1; }
[ ! -e "$folder" ] || { echo "::error::$folder is already there" >&2; exit 1; }
mkdir -p "$(dirname "$folder")"
mv "$archive/$from" "$folder"
# The store would keep the old images of a missing language.
for locale in "$@"; do
  [ -n "$(find "$folder/$locale" -maxdepth 1 -name '*.png' 2> /dev/null)" ] \
    || { echo "::error::$from/ on the screenshots branch has no images for $locale" >&2; exit 1; }
done
echo "$from"
