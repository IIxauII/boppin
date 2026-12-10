#!/usr/bin/env bash
# PROTOTYPE for #262, never merged: frames of the iOS Motion workflow's videos side by side, to look at a motion
# without playing it. usage: sheets.sh <folder of .mp4> <folder for the sheets> <close-ups.txt>
# Every video gets overview sheets, 4 frames a second, 10 across and 3 down, and a line of what it holds.
# Closer sheets, 9 across and 4 down, come from the video's .marks file, written by the stand-in as the UI test
# plays ("<start s> <seconds> <frames a second> <label>"), and from close-ups.txt, which asks for more:
# "<video> <start s> <seconds> <frames a second> <across>x<down> <frame width>".
# watch/ gets every video again at the screen's size in points, small enough to link from the screenshots branch.
set -euo pipefail

videos="$1"
out="$2"
spec="$3"
mkdir -p "$out/watch"

for video in "$videos"/*.mp4; do
  name="$(basename "$video" .mp4)"
  ffprobe -v error -select_streams v:0 -show_entries format=duration:stream=avg_frame_rate,nb_frames,width,height \
    -of default=noprint_wrappers=1 "$video" > "$out/$name.txt" || true
  ffmpeg -v error -y -i "$video" -vf "fps=4,scale=150:-1,tile=10x3" "$out/$name-overview-%02d.jpg" < /dev/null || echo "no overview of $name"
  ffmpeg -v error -y -i "$video" -vf "scale=402:-2" -r 30 -c:v libx264 -crf 27 -preset slow -pix_fmt yuv420p \
    -movflags +faststart -an "$out/watch/$name.mp4" < /dev/null || echo "no small copy of $name"
  [ -f "$videos/$name.marks" ] || continue
  cat "$videos/$name.marks" >> "$out/$name.txt"
  while read -r start seconds fps label; do
    [ -n "${label:-}" ] || continue
    ffmpeg -v error -y -ss "$start" -t "$seconds" -i "$video" -vf "fps=$fps,scale=200:-1,tile=9x4" \
      "$out/$name-$label-%02d.jpg" < /dev/null || echo "no close-up of $name at $label"
  done < "$videos/$name.marks"
done

# ffmpeg reads what it is given: without /dev/null it takes the rest of the list.
while read -r name start seconds fps grid width; do
  case "${name:-}" in "" | \#* | run) continue ;; esac
  ffmpeg -v error -y -ss "$start" -t "$seconds" -i "$videos/$name.mp4" -vf "fps=$fps,scale=$width:-1,tile=$grid" \
    "$out/$name-from-$start-%02d.jpg" < /dev/null || echo "no close-up of $name from $start"
done < "$spec"

ls -l "$out" | head -n 300
ls -l "$out/watch"
