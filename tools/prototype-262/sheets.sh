#!/usr/bin/env bash
# PROTOTYPE for #262, never merged: frames of the iOS Motion workflow's videos side by side, to look at a motion
# without playing it. usage: sheets.sh <folder of .mp4> <folder for the sheets> <close-ups.txt>
# Every video gets overview sheets, 4 frames a second, 10 across and 3 down, and a line of what it holds.
# close-ups.txt asks for more: "<video> <start s> <seconds> <frames a second> <across>x<down> <frame width>".
set -euo pipefail

videos="$1"
out="$2"
spec="$3"
mkdir -p "$out"

for video in "$videos"/*.mp4; do
  name="$(basename "$video" .mp4)"
  ffprobe -v error -select_streams v:0 -show_entries format=duration:stream=avg_frame_rate,nb_frames,width,height \
    -of default=noprint_wrappers=1 "$video" > "$out/$name.txt" || true
  ffmpeg -v error -y -i "$video" -vf "fps=4,scale=150:-1,tile=10x3" "$out/$name-overview-%02d.jpg" || echo "no overview of $name"
done

while read -r name start seconds fps grid width; do
  case "${name:-}" in "" | \#* | run) continue ;; esac
  ffmpeg -v error -y -ss "$start" -t "$seconds" -i "$videos/$name.mp4" -vf "fps=$fps,scale=$width:-1,tile=$grid" \
    "$out/$name-from-$start-%02d.jpg" || echo "no close-up of $name from $start"
done < "$spec"

ls -l "$out" | head -n 200
