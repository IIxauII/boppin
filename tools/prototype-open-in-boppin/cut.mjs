// PROTOTYPE for #254, never merged. Cuts a run's clips for looking at: per run a filmstrip of the first
// seconds after the tap, a frame every 0.2 s with the seconds since the tap on it, and a slower one, a frame
// a second, for what a cold start shows. Needs ffmpeg.
//
// usage: node tools/prototype-open-in-boppin/cut.mjs <out folder of the run> <folder to write to>
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const [out, to] = process.argv.slice(2);
const here = dirname(new URL(import.meta.url).pathname);
const { rows } = JSON.parse(execFileSync("node", [join(here, "times.mjs"), out, "--json"], { encoding: "utf8" }));
mkdirSync(`${to}/strips`, { recursive: true });
mkdirSync(`${to}/slow`, { recursive: true });
mkdirSync(`${to}/mid`, { recursive: true });
writeFileSync(`${to}/times.json`, JSON.stringify(rows, null, 2));

const FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
const ffmpeg = (args) => {
  const ran = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });
  if (ran.status !== 0) console.log(`ffmpeg failed: ${args.join(" ")}`);
  return ran.status === 0;
};

// simctl keeps a frame only when the screen changes: `fps` from the clip's start fills the still stretches, so a
// time in the clip is the same time on the simulator. Seeking the file instead would start at the next change.
const steady = (from) => `fps=30:start_time=0,trim=start=${from.toFixed(3)},setpts=PTS-STARTPTS`;
// Tenths of a second since the tap, on each frame; `lead` is how long before the tap the strip starts.
const since = (lead) =>
  `drawtext=fontfile=${FONT}:text='%{eif\\:trunc(max(t-${lead}\\,0))\\:d}.%{eif\\:mod(trunc(max(t-${lead}\\,0)*10)\\,10)\\:d} s':fontcolor=white:box=1:boxcolor=black:boxborderw=8:fontsize=64:x=(w-text_w)/2:y=h-190`;

for (const row of rows) {
  const clip = `${out}/clips/${row.run}.mp4`;
  if (!row.recorded || !existsSync(clip)) {
    console.log(`no clip for ${row.run}`);
    continue;
  }
  const tap = row.tap - row.recorded;
  const strip = (folder, lead, step, frames, columns, height) => {
    const from = Math.max(0, tap - lead);
    ffmpeg([
      "-i", clip,
      "-vf", `${steady(from)},tpad=stop_mode=clone:stop_duration=60,trim=duration=${(frames * step).toFixed(3)},${since(tap - from)},fps=${(1 / step).toFixed(4)}:start_time=0,scale=-2:${height},tile=${columns}x${Math.ceil(frames / columns)}`,
      "-frames:v", "1", "-c:v", "libwebp", "-q:v", "72", `${to}/${folder}/${row.run}.webp`,
    ]);
  };
  strip("strips", 0.2, 0.2, 16, 8, 640);
  strip("slow", 0, 1, 16, 8, 640);
  // A held answer's 3 s and what follows: a frame every 0.4 s.
  strip("mid", 0.2, 0.4, 16, 8, 640);
}
