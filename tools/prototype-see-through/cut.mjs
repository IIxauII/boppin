// PROTOTYPE for #242, never merged. Cuts one simulator's files for looking at: each screenshot as a small
// WebP, sheets that put the same moment of several runs side by side, and per run a filmstrip and a short
// animation from just before the tap. Needs ffmpeg.
//
// usage: node tools/prototype-see-through/cut.mjs <out folder of one simulator> <folder to write to> <its name>
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";

const [out, to, name] = process.argv.slice(2);
for (const folder of ["shots", "sheets", "strips", "moving"]) mkdirSync(`${to}/${folder}`, { recursive: true });

const FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
const ffmpeg = (args) => {
  const ran = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });
  if (ran.status !== 0) console.log(`ffmpeg failed: ${args.join(" ")}`);
  return ran.status === 0;
};

// The simulator's screenshots are 3×: a third is the size a person sees.
const shots = existsSync(`${out}/looked-at`) ? readdirSync(`${out}/looked-at`).filter((file) => file.endsWith(".png")) : [];
for (const shot of shots) {
  ffmpeg(["-i", `${out}/looked-at/${shot}`, "-vf", "scale=iw/3:-2", "-c:v", "libwebp", "-q:v", "82", `${to}/shots/${name}-${shot.replace(/\.png$/, ".webp")}`]);
}

const variants = ["top", "attr", "ffx", "none", "action"];
const sheets = {
  "presented-plain-card": variants.map((variant) => [`${variant}`, `${variant}-plain-1-card`]),
  "presented-plain-taking-a-while": variants.map((variant) => [`${variant}`, `${variant}-plain-2-taking-a-while`]),
  "presented-plain-second-sheet": variants.map((variant) => [`${variant}`, `${variant}-plain-3-second-sheet`]),
  "presented-plain-after": variants.map((variant) => [`${variant}`, `${variant}-plain-4-after`]),
  "presented-clear-card": variants.map((variant) => [`${variant}, superviews cleared`, `${variant}-clear-1-card`]),
  "presented-clear-second-sheet": variants.map((variant) => [`${variant}, superviews cleared`, `${variant}-clear-3-second-sheet`]),
};
// The detail runs, of whichever variants had them.
for (const variant of variants) {
  sheets[`${variant}-flow`] = [
    ["Safari's share sheet", `${variant}-plain-0-first-sheet`],
    ["bopping", `${variant}-plain-1-card`],
    ["taking a while", `${variant}-plain-2-taking-a-while`],
    ["Second share sheet", `${variant}-plain-3-second-sheet`],
    ["after Copy", `${variant}-plain-4-after`],
  ];
  sheets[`${variant}-leaving`] = ["close", "tap-beside", "drag-down"].flatMap((how) => [
    ["card", `${variant}-leave-by-${how}-1-card`],
    [`after ${how}`, `${variant}-leave-by-${how}-2-after`],
  ]);
  sheets[`${variant}-refused`] = [
    ["refused", `${variant}-refused-1-refused`],
    ["can try again", `${variant}-refused-try-again-1-refused`],
    ["tried again", `${variant}-refused-try-again-2-tried-again`],
    ["after Close", `${variant}-refused-try-again-3-after`],
  ];
  sheets[`${variant}-second-sheet`] = [
    ["title and artist", `${variant}-plain-3-second-sheet`],
    ["title alone", `${variant}-header-title-3-second-sheet`],
    ["the link alone", `${variant}-header-none-3-second-sheet`],
    ["own dimming kept", `${variant}-dim-kept-3-second-sheet`],
  ];
  sheets[`${variant}-backdrops`] = [
    ["a quarter black", `${variant}-plain-2-taking-a-while`],
    ["half black", `${variant}-scrim-dark-2-taking-a-while`],
    ["blur", `${variant}-scrim-blur-2-taking-a-while`],
    ["nothing", `${variant}-scrim-none-2-taking-a-while`],
    ["tall card", `${variant}-card-tall-2-taking-a-while`],
    ["tall card and blur", `${variant}-card-tall-blur-2-taking-a-while`],
  ];
  sheets[`${variant}-backdrops-second-sheet`] = [
    ["a quarter black", `${variant}-plain-3-second-sheet`],
    ["half black", `${variant}-scrim-dark-3-second-sheet`],
    ["blur", `${variant}-scrim-blur-3-second-sheet`],
    ["nothing", `${variant}-scrim-none-3-second-sheet`],
    ["tall card", `${variant}-card-tall-3-second-sheet`],
    ["own dimming kept", `${variant}-dim-kept-3-second-sheet`],
  ];
  sheets[`${variant}-backdrops-refused`] = [
    ["a quarter black", `${variant}-refused-try-again-1-refused`],
    ["blur", `${variant}-scrim-blur-refused-1-refused`],
    ["tall card", `${variant}-card-tall-refused-1-refused`],
  ];
  sheets[`${variant}-dark`] = [
    ["card", `${variant}-dark-1-card`],
    ["taking a while", `${variant}-dark-2-taking-a-while`],
    ["Second share sheet", `${variant}-dark-3-second-sheet`],
    ["after Copy", `${variant}-dark-4-after`],
    ["refused", `${variant}-dark-refused-1-refused`],
  ];
}

const clean = (text) => text.replace(/[':,\\]/g, " ");
for (const [sheet, columns] of Object.entries(sheets)) {
  const there = columns.filter(([, shot]) => existsSync(`${out}/looked-at/${shot}.png`));
  if (there.length === 0) {
    console.log(`nothing for ${sheet}`);
    continue;
  }
  const inputs = there.flatMap(([, shot]) => ["-i", `${out}/looked-at/${shot}.png`]);
  const each = there.map(([label], at) =>
    `[${at}:v]scale=402:-2,pad=iw+16:ih+56:8:48:white,drawtext=fontfile=${FONT}:text='${clean(label)}':fontcolor=black:fontsize=17:x=(w-text_w)/2:y=16[v${at}]`,
  );
  const joined = there.length === 1 ? `[v0]null[v]` : `${there.map((_, at) => `[v${at}]`).join("")}hstack=inputs=${there.length}[v]`;
  ffmpeg([...inputs, "-filter_complex", `${each.join(";")};${joined}`, "-map", "[v]", "-frames:v", "1", "-c:v", "libwebp", "-q:v", "80", `${to}/sheets/${name}-${sheet}.webp`]);
}

// Each run's clip, from just before the tap. simctl keeps a frame only when the screen changes: `fps` from the
// clip's start fills the still stretches, so a time in the clip is the same time on the simulator.
const marks = existsSync(`${out}/marks.jsonl`)
  ? readFileSync(`${out}/marks.jsonl`, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line))
  : [];
const runs = [...new Set(marks.map((mark) => mark.run))].filter((run) => run !== "none");
for (const run of runs) {
  const clip = `${out}/clips/${run}.mp4`;
  const of = marks.filter((mark) => mark.run === run);
  const recorded = of.find((mark) => mark.step === "recording" && mark.said === "started")?.at;
  const tap = of.find((mark) => mark.step === "tap")?.at;
  const stopped = of.find((mark) => mark.step === "recording-stopped")?.at;
  if (!existsSync(clip) || recorded === undefined || tap === undefined) {
    console.log(`no clip for ${run}`);
    continue;
  }
  const from = Math.max(0, tap - recorded - 0.5);
  const length = Math.min(14, Math.max(4, (stopped ?? tap + 10) - tap + 0.5));
  const steady = `fps=30:start_time=0,trim=start=${from.toFixed(3)},setpts=PTS-STARTPTS,trim=duration=${length.toFixed(3)}`;
  ffmpeg(["-i", clip, "-vf", `${steady},fps=${(12 / length).toFixed(4)}:start_time=0,scale=-2:640,tile=12x1`, "-frames:v", "1", "-c:v", "libwebp", "-q:v", "74", `${to}/strips/${name}-${run}.webp`]);
  ffmpeg(["-i", clip, "-vf", `${steady},fps=10,scale=300:-2`, "-loop", "0", "-c:v", "libwebp", "-q:v", "60", `${to}/moving/${name}-${run}.webp`]);
}
