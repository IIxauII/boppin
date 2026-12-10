/**
 * How one test ended in one xcodebuild run. `passed-again`: it failed, then passed when run once more, which
 * the iOS workflows' `-retry-tests-on-failure` lets a job pass on. A test that started and never ended, in a
 * job cut off or with a runner that died, is `failed`.
 */
export type Outcome = "passed" | "failed" | "passed-again" | "skipped";

export interface TestRun {
  test: string;
  outcome: Outcome;
  /** What each failed try said, without the file and line. */
  reasons: string[];
}

// An XCTest message can run to a whole element tree, and its tail holds what differs from run to run.
const REASON_LENGTH = 100;
const REASONS_SHOWN = 3;

// The "-[" keeps out the workflow's own script, which a job's log repeats and which greps for these lines.
const ENDED = /Test Case '-\[(\S+) (\w+)\]' (started|passed|failed|skipped)(?: \(Iteration (\d+) of \d+\))?/;
const SAID = / error: -\[(\S+) (\w+)\] : (.*)$/;
/** `Class.method`, without the module: two classes may each have a test of one name. */
const named = (moduleAndClass = "", method = "") => `${moduleAndClass.split(".").at(-1)}.${method}`;

/**
 * Every test of a job's log, in the order they ran. A log holds one xcodebuild run or several, as iOS Screens's
 * `light-and-dark` job's does, light and then dark, so a test passing in a later pass is a run of its own:
 * only a start that xcodebuild numbers as a second try continues the run before it.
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
    const said = SAID.exec(line);
    if (said && last !== undefined && last.test === named(said[1], said[2])) last.reasons.push((said[3] ?? "").trim().slice(0, REASON_LENGTH));
  }
  return runs.map(({ test, tries, reasons }) => ({ test, outcome: outcome(tries), reasons }));
}

function outcome(tries: string[]): Outcome {
  const last = tries.at(-1);
  if (last === "skipped") return "skipped";
  if (last !== "passed") return "failed";
  return tries.length > 1 ? "passed-again" : "passed";
}

export interface TestCount {
  ran: number;
  failed: number;
  passedAgain: number;
  /** What the failed tries said, and how often. */
  reasons: Map<string, number>;
}

/** One job of a workflow over many runs, such as Devices's iPad: its tests by name. */
export interface JobCount {
  jobs: number;
  tests: Map<string, TestCount>;
}

export function countJob(count: JobCount, log: string): void {
  count.jobs += 1;
  for (const run of testRuns(log)) {
    if (run.outcome === "skipped") continue;
    const test = count.tests.get(run.test) ?? { ran: 0, failed: 0, passedAgain: 0, reasons: new Map<string, number>() };
    count.tests.set(run.test, test);
    test.ran += 1;
    if (run.outcome === "failed") test.failed += 1;
    if (run.outcome === "passed-again") test.passedAgain += 1;
    for (const reason of run.reasons) test.reasons.set(reason, (test.reasons.get(reason) ?? 0) + 1);
  }
}

/** The tests that failed at least once, most failures first, each with what it said under it. */
export function tableLines(job: string, count: JobCount): string[] {
  const failing = [...count.tests]
    .filter(([, test]) => test.failed + test.passedAgain > 0)
    .sort(([a, x], [b, y]) => y.failed + y.passedAgain - (x.failed + x.passedAgain) || a.localeCompare(b));
  const lines = [`${job}: ${count.jobs} ${count.jobs === 1 ? "job" : "jobs"}, ${failing.length === 0 ? "no test failed" : "failed | failed, then passed | ran"}`];
  for (const [name, test] of failing) {
    lines.push(`  ${pad(test.failed)} | ${pad(test.passedAgain)} | ${pad(test.ran)}  ${name}`);
    const reasons = [...test.reasons].sort(([, x], [, y]) => y - x);
    for (const [reason, times] of reasons.slice(0, REASONS_SHOWN)) lines.push(`      ${pad(times)} x ${reason}`);
    if (reasons.length > REASONS_SHOWN) lines.push(`          and ${reasons.length - REASONS_SHOWN} more`);
  }
  return lines;
}

function pad(n: number): string {
  return String(n).padStart(3);
}
