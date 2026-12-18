export type Outcome = "passed" | "failed" | "passed-again" | "skipped";

export interface TestRun {
  readonly test: string;
  readonly outcome: Outcome;
  readonly reasons: readonly string[];
}

interface TestTries {
  readonly test: string;
  readonly tries: readonly string[];
  readonly reasons: readonly string[];
}

// An XCTest message can run to a whole element tree, and its tail holds what differs from run to run.
const REASON_LENGTH = 100;
const REASONS_SHOWN = 3;

// The "-[" keeps out the workflow's own script, which a job's log repeats and which greps for these lines.
const ENDED = /Test Case '-\[(\S+) (\w+)\]' (started|passed|failed|skipped)(?: \(Iteration (\d+) of \d+\))?/u;
const SAID = / error: -\[(\S+) (\w+)\] : (.*)$/u;
const TRIED = /UI test ([^\s#]+)#(\S+) (passed|failed|skipped) on try (\d+)(?:: (.*))?/u;
const named = (moduleAndClass = "", method = "") => `${moduleAndClass.split(".").at(-1)}.${method}`;

/**
 * One log can hold several xcodebuild runs, such as light and then dark, so a test that starts again is on its second
 * try only when xcodebuild numbers it so.
 */
export function testRuns(log: string): TestRun[] {
  const runs: { test: string; tries: string[]; reasons: string[] }[] = [];
  for (const line of log.split("\n")) {
    const ended = ENDED.exec(line);
    const last = runs.at(-1);
    if (ended) {
      const [, moduleAndClass, method, what = "", iteration = "1"] = ended;
      const test = named(moduleAndClass, method);
      if (what !== "started") {
        if (last?.test === test) last.tries[last.tries.length - 1] = what;
      } else if (Number(iteration) > 1 && last?.test === test) {
        last.tries.push("started");
      } else {
        runs.push({ test, tries: ["started"], reasons: [] });
      }
      continue;
    }
    const tried = TRIED.exec(line);
    if (tried) {
      const [, className, method, what = "", attempt = "1", reason] = tried;
      const test = named(className, method);
      const before = Number(attempt) > 1 ? runs.filter((run: TestTries) => run.test === test).at(-1) : undefined;
      const run = before ?? { test, tries: [], reasons: [] };
      if (before === undefined) runs.push(run);
      run.tries.push(what);
      if (reason !== undefined) run.reasons.push(reason.trim().slice(0, REASON_LENGTH));
      continue;
    }
    const said = SAID.exec(line);
    if (said && last !== undefined && last.test === named(said[1], said[2]))
      last.reasons.push((said[3] ?? "").trim().slice(0, REASON_LENGTH));
  }
  return runs.map(({ test, tries, reasons }: TestTries) => ({ test, outcome: outcome(tries), reasons }));
}

export interface Tried {
  readonly test: string;
  readonly ended: "passed" | "failed" | "skipped";
  readonly reason: string;
}

const TESTCASE = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/gu;
const ATTRIBUTE = /([\w:-]+)\s*=\s*"([^"]*)"/gu;
const FAILURE = /<(failure|error)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/u;

export function junitTests(xml: string): Tried[] {
  return [...xml.matchAll(TESTCASE)].map(([, attributes = "", body = ""]): Tried => {
    const { classname = "", name = "" } = attributesOf(attributes);
    const failure = FAILURE.exec(body);
    if (failure) {
      const said = attributesOf(failure[2] ?? "").message ?? unescaped(failure[3] ?? "");
      const reason =
        said
          .split("\n")
          .map((line) => line.trim())
          .find((line) => line !== "") ?? "";
      return { test: `${classname}#${name}`, ended: "failed", reason };
    }
    return { test: `${classname}#${name}`, ended: /<skipped\b/u.test(body) ? "skipped" : "passed", reason: "" };
  });
}

function attributesOf(text: string): Record<string, string> {
  return Object.fromEntries([...text.matchAll(ATTRIBUTE)].map(([, key = "", value = ""]) => [key, unescaped(value)]));
}

function unescaped(text: string): string {
  return text
    .replaceAll(/&#[Xx]([0-9A-Fa-f]+);/gu, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replaceAll(/&#(\d+);/gu, (_, decimal: string) => String.fromCodePoint(Number(decimal)))
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

export function triedLine(tried: Tried, attempt: number): string {
  return `UI test ${tried.test} ${tried.ended} on try ${attempt}${tried.reason === "" ? "" : `: ${tried.reason}`}`;
}

export interface SecondTry {
  readonly passedAgain: readonly string[];
  readonly failedTwice: readonly string[];
}

export function secondTry(failed: readonly Tried[], again: readonly Tried[]): SecondTry {
  const passed = new Set(again.filter((tried) => tried.ended === "passed").map((tried) => tried.test));
  const shown = (tried: Tried) => {
    const [className, method] = tried.test.split("#");
    return named(className, method);
  };
  return {
    passedAgain: failed.filter((tried) => passed.has(tried.test)).map((tried) => shown(tried)),
    failedTwice: failed.filter((tried) => !passed.has(tried.test)).map((tried) => shown(tried)),
  };
}

function outcome(tries: readonly string[]): Outcome {
  const last = tries.at(-1);
  if (last === "skipped") return "skipped";
  if (last !== "passed") return "failed";
  return tries.length > 1 ? "passed-again" : "passed";
}

export interface TestCount {
  readonly ran: number;
  readonly failed: number;
  readonly passedAgain: number;
  readonly reasons: ReadonlyMap<string, number>;
}

export interface JobCount {
  readonly jobs: number;
  readonly tests: ReadonlyMap<string, TestCount>;
}

export const NO_JOBS: JobCount = { jobs: 0, tests: new Map() };

export function countJob(count: JobCount, log: string): JobCount {
  const tests = new Map(count.tests);
  for (const run of testRuns(log)) {
    if (run.outcome === "skipped") continue;
    const before = tests.get(run.test) ?? { ran: 0, failed: 0, passedAgain: 0, reasons: new Map<string, number>() };
    const reasons = new Map(before.reasons);
    for (const reason of run.reasons) reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
    tests.set(run.test, {
      ran: before.ran + 1,
      failed: before.failed + (run.outcome === "failed" ? 1 : 0),
      passedAgain: before.passedAgain + (run.outcome === "passed-again" ? 1 : 0),
      reasons,
    });
  }
  return { jobs: count.jobs + 1, tests };
}

type NamedTest = readonly [name: string, test: TestCount];
type SaidTimes = readonly [reason: string, times: number];

export function tableLines(job: string, count: JobCount): string[] {
  const failing = [...count.tests]
    .filter(([, test]: NamedTest) => test.failed + test.passedAgain > 0)
    .toSorted(
      ([a, x]: NamedTest, [b, y]: NamedTest) =>
        y.failed + y.passedAgain - (x.failed + x.passedAgain) || a.localeCompare(b),
    );
  const lines = [
    `${job}: ${count.jobs} ${count.jobs === 1 ? "job" : "jobs"}, ${failing.length === 0 ? "no test failed" : "failed | failed, then passed | ran"}`,
  ];
  for (const [name, test] of failing) {
    lines.push(`  ${pad(test.failed)} | ${pad(test.passedAgain)} | ${pad(test.ran)}  ${name}`);
    const reasons = [...test.reasons].toSorted(([, x]: SaidTimes, [, y]: SaidTimes) => y - x);
    for (const [reason, times] of reasons.slice(0, REASONS_SHOWN)) lines.push(`      ${pad(times)} x ${reason}`);
    if (reasons.length > REASONS_SHOWN) lines.push(`          and ${reasons.length - REASONS_SHOWN} more`);
  }
  return lines;
}

function pad(n: number): string {
  return String(n).padStart(3);
}
