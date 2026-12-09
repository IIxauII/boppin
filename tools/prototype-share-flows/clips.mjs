// PROTOTYPE for #235, never merged. Cuts a run's clips for looking at: per run a filmstrip from the tap to the
// share sheet, and per kind of run (cold-1, warm-1, …) one video with the card flow left and the app flow right,
// both starting one second before the tap. Needs ffmpeg.
//
// usage: node tools/prototype-share-flows/clips.mjs <out folder of the run> <folder to write to>
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const [out, to] = process.argv.slice(2);
const here = dirname(new URL(import.meta.url).pathname);
const { rows } = JSON.parse(execFileSync("node", [join(here, "times.mjs"), out, "--json"], { encoding: "utf8" }));
mkdirSync(`${to}/strips`, { recursive: true });
mkdirSync(`${to}/pairs`, { recursive: true });
mkdirSync(`${to}/opens`, { recursive: true });
writeFileSync(`${to}/times.json`, JSON.stringify(rows, null, 2));

const LEAD = 1;
const FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
const ffmpeg = (args) => {
  const ran = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });
  if (ran.status !== 0) console.log(`ffmpeg failed: ${args.join(" ")}`);
  return ran.status === 0;
};

// Where in its clip a run's tap is, and where its share sheet has opened.
const cut = (row) => {
  const clip = `${out}/clips/${row.run}.mp4`;
  if (!row.recorded || !existsSync(clip)) return null;
  const tap = row.tap - row.recorded;
  // When the share sheet starts to open, the short link in hand. Not when it has opened: in a boppin app just
  // started, that was told ten seconds after the clip shows it open, while XCTest was attaching to the app.
  const shown = row.steps["sheet-presenting"];
  const ends = (row.stopped ?? row.tap + (shown ?? 10) + 6) - row.tap;
  return { clip, tap, shown, ends };
};

// simctl keeps a frame only when the screen changes: `fps` from the clip's start fills the still stretches, so a
// time in the clip is the same time on the simulator. Seeking the file instead would start at the next change.
const steady = (from) => `fps=30:start_time=0,trim=start=${from.toFixed(3)},setpts=PTS-STARTPTS`;

for (const row of rows) {
  const its = cut(row);
  if (!its) {
    console.log(`no clip for ${row.run}`);
    continue;
  }
  // Twelve frames, in two rows, from half a second before the tap to two and a half after the share sheet starts to open.
  const length = (its.shown ?? 6) + 2.5;
  ffmpeg([
    "-i", its.clip,
    "-vf", `${steady(Math.max(0, its.tap - 0.5))},trim=duration=${length.toFixed(3)},fps=${(12 / length).toFixed(4)}:start_time=0,scale=-2:800,tile=6x2`,
    "-frames:v", "1", "-c:v", "libwebp", "-q:v", "72", `${to}/strips/${row.run}.webp`,
  ]);
  // And how the share sheet opens: a frame each half second from just before it starts, with the seconds since the tap.
  if (its.shown === undefined) continue;
  const from = its.shown - 0.5;
  const since = `drawtext=fontfile=${FONT}:text='%{eif\\:trunc(t+${from.toFixed(2)})\\:d}.%{eif\\:mod(trunc((t+${from.toFixed(2)})*10)\\,10)\\:d} s':fontcolor=white:box=1:boxcolor=black:boxborderw=6:fontsize=54:x=(w-text_w)/2:y=h-150`;
  ffmpeg([
    "-i", its.clip,
    "-vf", `${steady(its.tap + from)},trim=duration=12,${since},fps=2:start_time=0,scale=-2:520,tile=12x2`,
    "-frames:v", "1", "-c:v", "libwebp", "-q:v", "70", `${to}/opens/${row.run}.webp`,
  ]);
}

const TOP = 120;
const text = (said, size, y) => `drawtext=fontfile=${FONT}:text='${said}':fontcolor=black:fontsize=${size}:x=(w-text_w)/2:y=${y}`;
const side = (input, its, title, under) =>
  `[${input}:v]${steady(Math.max(0, its.tap - LEAD))},scale=-2:1080,tpad=stop_mode=clone:stop_duration=120,` +
  `pad=iw+24:ih+${TOP}:12:${TOP}:white,${text(title, 26, 14)},${text(under, 19, 50)}`;
// Seconds since the tap, counted over both.
const clock = `drawtext=fontfile=${FONT}:text='%{eif\\:max(trunc(t-${LEAD})\\,0)\\:d}.%{eif\\:mod(max(trunc((t-${LEAD})*10)\\,0)\\,10)\\:d} s after the tap':fontcolor=0x6e6e6e:fontsize=20:x=(w-text_w)/2:y=86`;

const kinds = [...new Set(rows.map((row) => row.run.replace(/^(card|app)-/, "")))];
for (const kind of kinds) {
  const card = rows.find((row) => row.run === `card-${kind}`);
  const app = rows.find((row) => row.run === `app-${kind}`);
  const [left, right] = [card && cut(card), app && cut(app)];
  if (!left || !right) {
    console.log(`no pair for ${kind}`);
    continue;
  }
  const seconds = (its) => (its.shown === undefined ? "no share sheet" : `share sheet opens at ${its.shown.toFixed(1)} s`);
  const length = LEAD + Math.max(left.ends, right.ends) + 0.5;
  const pair = (counted) => ffmpeg([
    "-i", left.clip, "-i", right.clip,
    "-filter_complex",
    `${side(0, left, "In the card", seconds(left))}[a];${side(1, right, "Through the boppin app", seconds(right))}[b];` +
      `[a][b]hstack=inputs=2,trim=duration=${length.toFixed(3)}${counted ? `,${clock}` : ""},format=yuv420p[v]`,
    "-map", "[v]", "-c:v", "libx264", "-preset", "medium", "-crf", "27", "-movflags", "+faststart", `${to}/pairs/${kind}.mp4`,
  ]);
  // Without the clock if its text is refused: the pair matters more.
  if (!pair(true)) pair(false);
}
