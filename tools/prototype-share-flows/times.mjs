// PROTOTYPE for #235, never merged. Reads a run's marks.jsonl and xcodebuild.log and prints, per run of a flow,
// how long after the tap each step happened. The tap is XCTest's own "Synthesize event" between the test's
// tap-before and tap-after marks: the test's own clock around `tap()` also counts XCTest's waits for idle.
//
// usage: node tools/prototype-share-flows/times.mjs <out folder> [--json]
import { readFileSync } from "node:fs";

const [out, format] = process.argv.slice(2);
const marks = readFileSync(`${out}/marks.jsonl`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
const log = readFileSync(`${out}/xcodebuild.log`, "utf8").split("\n");

// Every synthesized event's time, as the log's clock says it. The log's clock has no zone: `zone` shifts it.
const events = [];
let started = null;
for (const line of log) {
  const start = line.match(/t =\s+([\d.]+)s Start Test at (\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d\.\d+)/);
  if (start) started = Date.parse(`${start[2]}T${start[3]}Z`) / 1000 - Number(start[1]);
  const event = line.match(/t =\s+([\d.]+)s\s+Synthesize event/);
  if (event && started !== null) events.push(started + Number(event[1]));
}

const runs = new Map();
for (const mark of marks) {
  if (mark.run === "none" || mark.step === "run") continue;
  if (!runs.has(mark.run)) runs.set(mark.run, []);
  runs.get(mark.run).push(mark);
}

const firstTap = marks.find((mark) => mark.step === "tap-before");
// Whole hours between the log's clock and the marks': the shift that puts an event right after the first tap-before.
const zones = Array.from({ length: 29 }, (_, hours) => (hours - 14) * 3600);
const zone = (firstTap && zones.find((shift) => events.some((event) => event + shift >= firstTap.at - 0.05 && event + shift <= firstTap.at + 10))) || 0;

const STEPS = {
  card: ["card-loaded", "card-appeared", "text-read", "bop-asked", "bop-answered", "sheet-presenting", "sheet-shown", "sheet-seen"],
  app: ["action-loaded", "action-opens-app", "app-took-link", "bop-asked", "bop-answered", "bop-made", "sheet-presenting", "sheet-shown", "sheet-seen"],
};

const rows = [];
for (const [name, its] of runs) {
  const flow = name.split("-")[0];
  const at = (step) => its.filter((mark) => mark.step === step).at(-1)?.at;
  // After a lost tap the run counts from the second one.
  const before = at("tap-before");
  const again = at("tap-again");
  const from = again ?? before;
  const until = its.filter((mark) => mark.step === "tap-after" && mark.at >= from)[0]?.at;
  const tap = events.map((event) => event + zone).find((event) => event >= from - 0.05 && event <= (until ?? from + 10) + 0.05);
  const pids = [...new Set(its.filter((mark) => mark.pid).map((mark) => mark.pid))];
  // When the run's clip started and stopped, as the helper heard simctl say it.
  const recorded = its.find((mark) => mark.step === "recording" && mark.said === "started")?.at;
  const stopped = its.find((mark) => mark.step === "recording-stopped")?.at;
  const row = { run: name, flow, tappedAgain: again !== undefined, tapFound: tap !== undefined, tap: tap ?? from, recorded, stopped, pids, steps: {}, odd: [] };
  for (const step of STEPS[flow] ?? []) {
    const when = at(step);
    if (when !== undefined) row.steps[step] = Number((when - row.tap).toFixed(3));
  }
  for (const mark of its) {
    if (/never|not-|could-not|no-application|refused|nothing/.test(mark.step)) row.odd.push(mark.step);
  }
  rows.push(row);
}

if (format === "--json") {
  console.log(JSON.stringify({ zone, events: events.length, rows }, null, 2));
} else {
  for (const flow of Object.keys(STEPS)) {
    console.log(`\n${flow}: seconds after the tap`);
    console.log(["run", ...STEPS[flow], "pids", "notes"].join(" | "));
    for (const row of rows.filter((each) => each.flow === flow)) {
      const notes = [row.tapFound ? "" : "tap from the test's clock", row.tappedAgain ? "tapped again" : "", ...row.odd].filter(Boolean).join(", ");
      console.log([row.run, ...STEPS[flow].map((step) => row.steps[step]?.toFixed(2) ?? "-"), row.pids.join(","), notes].join(" | "));
    }
  }
}
