// PROTOTYPE for #254, never merged. A against C: per way (a: the boppin app makes the bop; cw: the card makes it
// and hands it over whole; cl: the card makes it and hands over its share ID, which the boppin app reads again) and
// kind of run (warm, held, cold), the median and range of each piece of the way from the tap to the Bop page.
// Reads what times.mjs works out; a run is named `<way>-<kind>[-<n>]`.
//
// usage: node tools/prototype-open-in-boppin/speed.mjs <out folder> [--json]
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";

const [out, format] = process.argv.slice(2);
const here = dirname(new URL(import.meta.url).pathname);
const { rows } = JSON.parse(execFileSync("node", [join(here, "times.mjs"), out, "--json"], { encoding: "utf8" }));

const WAYS = { a: "A", cw: "C, whole bop", cl: "C, share ID" };
// Each piece as [from, to]: seconds between two steps; from "tap" it is the time since the tap.
const PIECES = [
  ["tap to the action up", "tap", "action-loaded"],
  ["the action up to its open call", "action-loaded", "action-opens-app"],
  ["the request for the bop", "bop-asked", "bop-answered"],
  ["the boppin app's read of the bop", "bop-read-asked", "bop-read-answered"],
  ["the open call to boppin having the link", "action-opens-app", "app-took-link"],
  ["boppin having the link to the bop made", "app-took-link", "bop-made"],
  ["tap to the bop made", "tap", "bop-made"],
  ["tap to the Bop page, the app's clock", "tap", "bop-page-appeared"],
  ["tap to the Bop page, the test's clock", "tap", "bop-page-seen"],
];

const seenPids = new Set();
const groups = new Map();
for (const row of rows) {
  // Whether each process was still running from an earlier run, read in the runs' own order.
  const reused = { action: seenPids.has(row.pids?.action), app: seenPids.has(row.pids?.app) };
  for (const pid of Object.values(row.pids ?? {})) if (pid) seenPids.add(pid);
  const named = row.run.match(/^(a|cw|cl)-(warm|held|cold)/);
  if (!named) continue;
  const key = `${named[1]}-${named[2]}`;
  if (!groups.has(key)) groups.set(key, { way: named[1], kind: named[2], runs: [] });
  const at = (step) => (step === "tap" ? 0 : row.steps[step]);
  const pieces = {};
  for (const [name, from, to] of PIECES) {
    if (at(from) !== undefined && at(to) !== undefined) pieces[name] = Number((at(to) - at(from)).toFixed(3));
  }
  groups.get(key).runs.push({ run: row.run, tapFound: row.tapFound, reused, pieces, odd: row.odd });
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const summary = [...groups.values()].map((group) => ({
  way: group.way,
  kind: group.kind,
  runs: group.runs.length,
  actionReused: group.runs.filter((run) => run.reused.action).length,
  appReused: group.runs.filter((run) => run.reused.app).length,
  pieces: Object.fromEntries(
    PIECES.map(([name]) => {
      const values = group.runs.map((run) => run.pieces[name]).filter((value) => value !== undefined);
      return [name, values.length ? { median: Number(median(values).toFixed(3)), min: Math.min(...values), max: Math.max(...values), of: values.length } : null];
    }),
  ),
  each: group.runs,
}));

if (format === "--json") {
  console.log(JSON.stringify(summary, null, 2));
} else {
  for (const kind of ["warm", "held", "cold"]) {
    const of = summary.filter((group) => group.kind === kind);
    if (of.length === 0) continue;
    console.log(`\n${kind}: seconds, median (least to most)`);
    console.log(["piece", ...of.map((group) => `${WAYS[group.way]} (${group.runs} runs)`)].join(" | "));
    for (const [name] of PIECES) {
      const cells = of.map((group) => {
        const piece = group.pieces[name];
        if (!piece) return "-";
        return piece.of === 1 ? piece.median.toFixed(2) : `${piece.median.toFixed(2)} (${piece.min.toFixed(2)} to ${piece.max.toFixed(2)})`;
      });
      console.log([name, ...cells].join(" | "));
    }
    console.log(["runs whose action was still running", ...of.map((group) => `${group.actionReused} of ${group.runs}`)].join(" | "));
    console.log(["runs whose boppin app was still running", ...of.map((group) => `${group.appReused} of ${group.runs}`)].join(" | "));
  }
  console.log("\neach run: tap to the bop made, tap to the Bop page by the app's clock");
  for (const group of summary) {
    for (const run of group.each) {
      const notes = [run.tapFound ? "" : "tap from the test's clock", ...run.odd].filter(Boolean).join(", ");
      console.log([run.run, run.pieces["tap to the bop made"]?.toFixed(2) ?? "-", run.pieces["tap to the Bop page, the app's clock"]?.toFixed(2) ?? "-", notes].join(" | "));
    }
  }
}
