// PROTOTYPE for #254, never merged. Reads a run's marks.jsonl and xcodebuild.log and prints, per run of Open in
// boppin, how long after the tap each step happened, and how long each open call took to answer. The tap is
// XCTest's own "Synthesize event" between the test's tap-before and tap-after marks: the test's own clock around
// `tap()` also counts XCTest's waits for idle.
//
// usage: node tools/prototype-open-in-boppin/times.mjs <out folder> [--json]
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

const STEPS = [
  "action-loaded", "action-appeared", "card-says-opening", "card-says-bopping", "action-opens-app", "action-opened-app",
  "action-could-not-open-app", "card-says-could-not-open", "card-says-no-bop", "action-ends-saying-nothing", "app-took-link",
  "bop-asked", "bop-answered", "bop-read-asked", "bop-read-answered", "bop-made", "bop-page-appeared",
  "bop-page-seen", "refusal-seen", "try-again", "close",
];
const ANSWERS = ["action-opened-app", "action-could-not-open-app", "action-heard-nothing", "action-found-no-open", "action-found-no-application"];

const rows = [];
for (const [name, its] of runs) {
  const first = (step) => its.find((mark) => mark.step === step)?.at;
  const from = first("tap-before");
  if (from === undefined) continue;
  const until = first("tap-after");
  const tap = events.map((event) => event + zone).find((event) => event >= from - 0.05 && event <= (until ?? from + 10) + 0.05);
  const recorded = its.find((mark) => mark.step === "recording" && mark.said === "started")?.at;
  const stopped = its.find((mark) => mark.step === "recording-stopped")?.at;
  const row = { run: name, tapFound: tap !== undefined, tap: tap ?? from, recorded, stopped, steps: {}, calls: [], odd: [] };
  // The action's process and the boppin app's: a pid seen in an earlier run was still running at this tap.
  const pidOf = (step) => its.find((mark) => mark.step === step)?.pid;
  row.pids = { action: pidOf("action-loaded"), app: pidOf("app-took-link") };
  for (const step of STEPS) {
    const when = first(step);
    if (when !== undefined) row.steps[step] = Number((when - row.tap).toFixed(3));
  }
  // Each open call with the answer that followed it, by the action's own clock.
  const told = its.filter((mark) => mark.pid).sort((a, b) => a.at - b.at);
  told.forEach((mark, at) => {
    if (mark.step !== "action-opens-app") return;
    const answer = told.slice(at + 1).find((later) => ANSWERS.includes(later.step) || later.step === "action-opens-app");
    row.calls.push({ answer: answer && answer.step !== "action-opens-app" ? answer.step : "none", after: answer ? Number((answer.at - mark.at).toFixed(3)) : null });
  });
  for (const mark of its) {
    if (/never|heard-nothing|no-application|no-open|no-bop|refused$|safari-/.test(mark.step)) row.odd.push(mark.step);
  }
  rows.push(row);
}

if (format === "--json") {
  console.log(JSON.stringify({ zone, events: events.length, rows }, null, 2));
} else {
  console.log("seconds after the tap");
  console.log(["run", ...STEPS, "calls", "notes"].join(" | "));
  for (const row of rows) {
    const calls = row.calls.map((call) => `${call.answer} after ${call.after?.toFixed(3) ?? "-"}`).join("; ");
    const notes = [row.tapFound ? "" : "tap from the test's clock", ...row.odd].filter(Boolean).join(", ");
    console.log([row.run, ...STEPS.map((step) => row.steps[step]?.toFixed(2) ?? "-"), calls, notes].join(" | "));
  }
}
