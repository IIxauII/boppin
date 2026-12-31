import { extractSwiftTestMethods, IOS_UI_TEST_SHARDS } from "../ios-ui-shards.ts";
import { field } from "../json.ts";

// GitHub Free allows 5 concurrent macOS jobs; keep at least 1 free for another PR's iOS Build.
const MAX_MACOS_SLOTS = 4;

export interface ShardSources {
  readonly uiTestFiles: Readonly<Record<string, string>>;
  readonly workflow: string;
  readonly shards?: readonly (readonly string[])[];
}

interface MatrixEntry {
  readonly name: string;
  readonly shard: number;
}

function extractLeaveForSafari(workflow: string): string[] | null {
  const lines = workflow.split("\n");
  const start = lines.findIndex((line) => /^[ \t]*LEAVE_FOR_SAFARI:\s*>-\s*$/u.test(line));
  if (start < 0) return null;
  const header = lines[start] ?? "";
  const indent = header.length - header.trimStart().length;
  const tests: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const trimmed = line.trim();
    if (trimmed === "") continue;
    const leading = line.length - line.trimStart().length;
    if (leading <= indent) break;
    tests.push(...trimmed.split(/\s+/u));
  }
  return tests;
}

function extractWorkflowEntries(workflow: string): {
  readonly entries: readonly MatrixEntry[] | null;
  readonly problems: string[];
} {
  const match = /github\.event\.label\.name\s*==\s*'screens'\s*&&\s*'(\[[^\n']+\])'/u.exec(workflow);
  if (match?.[1] === undefined) return { entries: null, problems: ["ios-screens.yml has no PR screens matrix JSON"] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(match[1]);
  } catch (error) {
    return {
      entries: null,
      problems: [
        `ios-screens.yml PR screens matrix is invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
      ],
    };
  }
  if (!Array.isArray(parsed)) return { entries: null, problems: ["ios-screens.yml PR screens matrix is not a list"] };
  const entries: MatrixEntry[] = [];
  for (const entry of parsed) {
    const name = field(entry, "name");
    const shard = field(entry, "shard");
    if (typeof name !== "string" || typeof shard !== "number" || !Number.isInteger(shard)) {
      return {
        entries: null,
        problems: [
          `ios-screens.yml PR screens matrix entry needs string name and integer shard: ${JSON.stringify(entry)}`,
        ],
      };
    }
    entries.push({ name, shard });
  }
  return { entries, problems: [] };
}

function extraFileProblems(uiTestFiles: Readonly<Record<string, string>>): string[] {
  const problems: string[] = [];
  for (const [file, content] of Object.entries(uiTestFiles)) {
    if (file === "ScreensTests.swift" || file === "LiveTests.swift" || !file.endsWith(".swift")) continue;
    const extra = extractSwiftTestMethods(content);
    if (extra.length > 0) {
      problems.push(`ios/UITests/${file} declares UI tests outside ScreensTests.swift: ${extra.join(", ")}`);
    }
  }
  return problems;
}

function safariProblems(
  workflow: string,
  declaredSet: ReadonlySet<string>,
): {
  readonly safariSet: Set<string>;
  readonly problems: string[];
} {
  const problems: string[] = [];
  const safari = extractLeaveForSafari(workflow);
  if (safari === null || safari.length === 0) problems.push("ios-screens.yml has no LEAVE_FOR_SAFARI list");
  const safariSet = new Set<string>();
  for (const test of safari ?? []) {
    if (safariSet.has(test)) problems.push(`LEAVE_FOR_SAFARI lists ${test} more than once`);
    safariSet.add(test);
    if (!declaredSet.has(test)) problems.push(`LEAVE_FOR_SAFARI names ${test}, which is not in ScreensTests.swift`);
  }
  return { safariSet, problems };
}

function assignmentProblems(
  declaredSet: ReadonlySet<string>,
  safariSet: ReadonlySet<string>,
  shards: readonly (readonly string[])[],
): string[] {
  const problems: string[] = [];
  if (shards.length === 0) problems.push("iOS UI test shard list is empty");
  const seen = new Map<string, number>();
  shards.forEach((shard, index) => {
    const number = index + 1;
    if (shard.length === 0) problems.push(`iOS UI test shard ${number} is empty`);
    for (const test of shard) {
      const previous = seen.get(test);
      if (previous !== undefined) {
        problems.push(`${test} appears in shard ${previous} and shard ${number}`);
        continue;
      }
      seen.set(test, number);
      if (safariSet.has(test)) problems.push(`${test} is in LEAVE_FOR_SAFARI and must not be in shard ${number}`);
      else if (!declaredSet.has(test))
        problems.push(`shard ${number} names ${test}, which is not in ScreensTests.swift`);
    }
  });
  for (const test of declaredSet) {
    if (!safariSet.has(test) && !seen.has(test)) problems.push(`${test} is not assigned to any iOS UI test shard`);
  }
  return problems;
}

function workflowProblems(workflow: string, shardCount: number): string[] {
  const parsed = extractWorkflowEntries(workflow);
  if (parsed.entries === null) return parsed.problems;
  const problems: string[] = [];
  const names = new Set<string>();
  for (const { name, shard } of parsed.entries) {
    if (names.has(name)) problems.push(`ios-screens.yml PR screens matrix duplicates job name ${name}`);
    names.add(name);
    if (!/^ui-tests-\d+$/u.test(name)) {
      problems.push(
        `ios-screens.yml PR screens matrix job ${name} (shard ${shard}) must match ui-tests-<n> for screens-plan`,
      );
    }
  }
  const workflowShards = parsed.entries.map((entry) => entry.shard);
  const expected = Array.from({ length: shardCount }, (_, index) => index + 1);
  const actual = workflowShards.toSorted((a, b) => a - b);
  if (actual.length !== expected.length || actual.some((value, index) => value !== expected[index])) {
    problems.push(
      `ios-screens.yml PR screens matrix runs shards [${workflowShards.join(", ")}], expected [${expected.join(", ")}]`,
    );
  }
  const slots = 1 + Math.max(shardCount, workflowShards.length);
  if (slots > MAX_MACOS_SLOTS) {
    problems.push(
      `PR screens uses ${slots} concurrent macOS slots (1 snapshots + ${slots - 1} shards), exceeding the limit of ${MAX_MACOS_SLOTS}`,
    );
  }
  return problems;
}

export function shardProblems(sources: ShardSources): string[] {
  const shards = sources.shards ?? IOS_UI_TEST_SHARDS;
  const screensSource = sources.uiTestFiles["ScreensTests.swift"];
  if (screensSource === undefined) return ["ios/UITests/ScreensTests.swift is missing"];
  const declaredSet = new Set(extractSwiftTestMethods(screensSource));
  const safari = safariProblems(sources.workflow, declaredSet);
  return [
    ...extraFileProblems(sources.uiTestFiles),
    ...safari.problems,
    ...assignmentProblems(declaredSet, safari.safariSet, shards),
    ...workflowProblems(sources.workflow, shards.length),
  ];
}
