#!/usr/bin/env bash
# usage: .github/listing-images.sh <app-store|google-play> <folder> <locale>...
# A store listing's screenshots, for both boppin apps' submissions and the Android Listing workflow: the store's set
# of the commit tools/listing/images.txt names on the screenshots branch, put at <folder>, one folder per locale.
# Fails unless every locale given has images: the store would keep the old ones of a missing language. Prints the
# set's path on the branch. Errors go to stderr, so a caller that reads the path still shows them.
#
# Needs only bash and git, from the repository's root, with origin to fetch the screenshots branch from.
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
for locale in "$@"; do
  [ -n "$(find "$folder/$locale" -maxdepth 1 -name '*.png' 2> /dev/null)" ] \
    || { echo "::error::$from/ on the screenshots branch has no images for $locale" >&2; exit 1; }
done
echo "$from"
