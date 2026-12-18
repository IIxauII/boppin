/**
 * How one test ended in one run of the UI tests. `passed-again`: it failed, then passed when run once more, which
 * the iOS workflows' `-retry-tests-on-failure` and the Android workflows' tools/android-ui-tests.ts let a job pass on.
 * A test that started and never ended, in a job cut off or with a runner that died, is `failed`.
 */
export type Outcome = "passed" | "failed" | "passed-again" | "skipped";

export interface TestRun {
  readonly test: string;
  readonly outcome: Outcome;
  /** What each failed try said, without the file and line. */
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
// What tools/android-ui-tests.ts writes of each test after each try (`triedLine`).
const TRIED = /UI test ([^\s#]+)#(\S+) (passed|failed|skipped) on try (\d+)(?:: (.*))?/u;
/** `Class.method`, without the module or package: two classes may each have a test of one name. */
const named = (moduleAndClass = "", method = "") => `${moduleAndClass.split(".").at(-1)}.${method}`;

/**
 * Every test of a job's log, in the order they ran. A log holds one xcodebuild run or several, as iOS Screens's
 * `light-and-dark` job's does, light and then dark, so a test passing in a later pass is a run of its own:
 * only a start that xcodebuild numbers as a second try continues the run before it. An Android job's second try
 * comes after the whole first, and continues the test's last run.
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

/** How Gradle's JUnit results say one Android UI test ended. */
export interface Tried {
  /** `de.boppin.ScreensTest#thePasteBoxEmpty`, as AndroidJUnitRunner's `class` argument names one test. */
  readonly test: string;
  readonly ended: "passed" | "failed" | "skipped";
  /** The failure's first line; empty when it didn't fail. */
  readonly reason: string;
}

const TESTCASE = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/gu;
const ATTRIBUTE = /([\w:-]+)\s*=\s*"([^"]*)"/gu;
const FAILURE = /<(failure|error)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/u;

/** Every test of one JUnit XML file, as the Android Gradle plugin writes one per device. */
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

/** The line a try writes to the job's log for each test, which `testRuns` reads back. */
export function triedLine(tried: Tried, attempt: number): string {
  return `UI test ${tried.test} ${tried.ended} on try ${attempt}${tried.reason === "" ? "" : `: ${tried.reason}`}`;
}

export interface SecondTry {
  readonly passedAgain: readonly string[];
  readonly failedTwice: readonly string[];
}

/** A test the second try gives no result for counts as failed twice. */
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
  /** What the failed tries said, and how often. */
  readonly reasons: ReadonlyMap<string, number>;
}

/** One job of a workflow over many runs, such as Devices's iPad: its tests by name. */
export interface JobCount {
  readonly jobs: number;
  readonly tests: ReadonlyMap<string, TestCount>;
}

export const NO_JOBS: JobCount = { jobs: 0, tests: new Map() };

/** `count` with the job whose log this is added. */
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

/** The tests that failed at least once, most failures first, each with what it said under it. */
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
