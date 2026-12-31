import { field } from "./json.ts";

// GitHub Free allows 5 concurrent macOS jobs; keep at least 1 free for another PR's iOS Build.
const MAX_MACOS_SLOTS = 4;

// Balanced by measured macOS CI durations so the 3 shards finish together alongside `snapshots` (4 of 5 macOS slots).
export const IOS_UI_TEST_SHARDS: readonly (readonly string[])[] = [
  [
    "testAPasteAddressOnTheFirstOpen",
    "testAPasteAddressOverABopPage",
    "testAPastesWaitAndItsGiveUpAt10s",
    "testARefusalAboveThePasteBox",
    "testHowToShareInEnglish",
    "testHowToShareOpensSlide1",
    "testLinksFromOtherMusicAppsInGerman",
    "testTheAddressOfABopPageIsNeverAutoOpened",
    "testTheAddressOfTheMusicAppPickerDuringAClaimedLinksWait",
    "testTheAddressOfTheMusicAppPickerOnTheFirstOpen",
    "testTheFirstOpenSlidesInEnglish",
    "testTheShareCardWhenTheBoppinAppDidNotOpen",
    "testTheStandInServesTheSavedAnswers",
  ],
  [
    "testAClaimedLinkOpenedWarmLandsOnTheBopPage",
    "testAClaimedLinkWithNoConnectionEndsOnTheFirstScreen",
    "testARefusalOnTheShareCard",
    "testAnUnknownMusicAppAndMoreAppsOpen",
    "testLinksFromOtherMusicAppsInEnglish",
    "testTheAddressOfTheMusicAppPickerOverABopPage",
    "testTheBopPagesShareSheetNamesTheSong",
    "testTheMakersBopPage",
    "testThePasteBoxWithSuggestions",
    "testTheReceiversBopPageThroughAClaimedLink",
    "testTheShareCardInGerman",
    "testTheStoreListingsScreensInEnglish",
  ],
  [
    "testAClaimedLinkToAMissingBopEndsOnTheFirstScreen",
    "testAClaimedLinksWait",
    "testAClaimedLinksWaitWithASavedMusicAppGivesUpAt10s",
    "testAPasteAddressOverSettingsAndHowToShare",
    "testAPasteAddressOverThePasteScreen",
    "testAPickedSuggestionsWaitShowsItsCoverOnTheRecord",
    "testHowToShareInGerman",
    "testSettingsSetsAndClearsTheSavedMusicApp",
    "testTheFirstOpenSlidesInGerman",
    "testThePasteBoxEmpty",
    "testTheShareCardOfOpenInMyMusicAppWaitingThenGivingUp",
    "testTheShareCardWaitingThenGivingUp",
    "testTheStoreListingsScreensInGerman",
  ],
];

export interface ShardSources {
  readonly uiTestFiles: Readonly<Record<string, string>>;
  readonly workflow: string;
  readonly shards?: readonly (readonly string[])[];
}

export function extractSwiftTestMethods(source: string): string[] {
  const withoutComments = source.replaceAll(/\/\*[\s\S]*?\*\//gu, "").replaceAll(/\/\/.*$/gmu, "");
  const tests: string[] = [];
  for (const line of withoutComments.split("\n")) {
    if (/\b(?:file)?private\b/u.test(line)) continue;
    const match = /\bfunc\s+(test[A-Za-z0-9_]+)\s*\(\s*\)/u.exec(line);
    if (match?.[1] !== undefined) tests.push(match[1]);
  }
  return tests;
}

export function onlyTestingArgs(
  shard: number,
  screensTestsSource: string,
  shards: readonly (readonly string[])[] = IOS_UI_TEST_SHARDS,
): string[] {
  if (!Number.isInteger(shard) || shard < 1 || shard > shards.length) {
    throw new Error(`Invalid iOS UI test shard ${String(shard)}: expected an integer between 1 and ${shards.length}`);
  }
  const declared = new Set(extractSwiftTestMethods(screensTestsSource));
  const selected = shards[shard - 1] ?? [];
  const missing = selected.filter((test) => !declared.has(test));
  if (missing.length > 0) {
    throw new Error(`ios/UITests/ScreensTests.swift has no ${missing.join(", ")} (named by shard ${shard})`);
  }
  return selected.map((test) => `-only-testing:UITests/ScreensTests/${test}`);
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
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    const leading = line.length - line.trimStart().length;
    if (leading <= indent) break;
    tests.push(...trimmed.split(/\s+/u));
  }
  return tests;
}

function extractWorkflowShards(workflow: string): number[] | string {
  const match = /github\.event\.label\.name\s*==\s*'screens'\s*&&\s*'(\[[^\n']+\])'/u.exec(workflow);
  if (match?.[1] === undefined) return "ios-screens.yml has no PR screens matrix JSON";
  let parsed: unknown;
  try {
    parsed = JSON.parse(match[1]);
  } catch (error) {
    return `ios-screens.yml PR screens matrix is invalid JSON: ${error instanceof Error ? error.message : String(error)}`;
  }
  if (!Array.isArray(parsed)) return "ios-screens.yml PR screens matrix is not a list";
  const shardNumbers: number[] = [];
  for (const entry of parsed) {
    const shard = field(entry, "shard");
    if (typeof shard !== "number" || !Number.isInteger(shard)) {
      return `ios-screens.yml PR screens matrix entry is missing an integer shard: ${JSON.stringify(entry)}`;
    }
    shardNumbers.push(shard);
  }
  return shardNumbers;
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
  declared: readonly string[],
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
  for (const test of declared) {
    if (!safariSet.has(test) && !seen.has(test)) problems.push(`${test} is not assigned to any iOS UI test shard`);
  }
  return problems;
}

function workflowProblems(workflow: string, shardCount: number): string[] {
  const workflowShards = extractWorkflowShards(workflow);
  if (typeof workflowShards === "string") return [workflowShards];
  const problems: string[] = [];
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
  const declared = extractSwiftTestMethods(screensSource);
  const declaredSet = new Set(declared);
  const safari = safariProblems(sources.workflow, declaredSet);
  return [
    ...extraFileProblems(sources.uiTestFiles),
    ...safari.problems,
    ...assignmentProblems(declared, declaredSet, safari.safariSet, shards),
    ...workflowProblems(sources.workflow, shards.length),
  ];
}
