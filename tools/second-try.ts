import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { junitTests, secondTry, type SecondTry, type Tried, triedLine } from "./ui-test-failures.ts";

export type Gradle = (args: readonly string[]) => number;

// AndroidJUnitRunner counts tests per run, so keeping a shard index on a narrower retry skips failed tests.
const SHARD_ARGUMENT = /^-Pandroid\.testInstrumentationRunnerArguments\.(numShards|shardIndex)(?:=|$)/u;

// Maven Central's 429 has come back 9 s after one.
export const BEFORE_GRADLE_AGAIN_SECONDS = Number(
  readFileSync(new URL("./gradle-again-seconds.txt", import.meta.url), "utf8"),
);

interface Attempt {
  readonly status: number;
  readonly tried: readonly Tried[];
}

function foldersIn(android: string) {
  return {
    results: join(android, "app/build/outputs/androidTest-results/connected"),
    pictures: join(android, "app/build/outputs/connected_android_test_additional_output"),
    report: join(android, "app/build/reports/androidTests/connected"),
    firstTry: join(android, "app/build/first-try"),
  };
}
type Folders = Readonly<ReturnType<typeof foldersIn>>;

function resultsIn(folder: string): Tried[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => /(^|\/)TEST-[^/]*\.xml$/u.test(file))
    .flatMap((file) => junitTests(readFileSync(join(folder, file), "utf8")));
}

const testedNothing = ({ status, tried }: Attempt) => status !== 0 && tried.length === 0;

// Gradle empties these before each run.
const SET_ASIDE = ["results", "pictures", "report"] as const;
const asideIn = (folders: Folders, name: (typeof SET_ASIDE)[number]) => join(folders.firstTry, name);

function setAside(folders: Folders): void {
  rmSync(folders.firstTry, { recursive: true, force: true });
  mkdirSync(folders.firstTry, { recursive: true });
  for (const name of SET_ASIDE) {
    if (existsSync(folders[name])) renameSync(folders[name], asideIn(folders, name));
  }
}

function putBack(folders: Folders): void {
  const pictures = asideIn(folders, "pictures");
  if (existsSync(pictures)) cpSync(pictures, folders.pictures, { recursive: true, force: false });
  const report = asideIn(folders, "report");
  if (existsSync(report)) {
    mkdirSync(folders.report, { recursive: true });
    renameSync(report, join(folders.report, "first-try"));
  }
}

export function testsWithSecondTry(
  android: string,
  title: string,
  asked: readonly string[],
  gradle: Gradle,
  say: (line: string) => void,
  wait: (seconds: number) => void,
): number {
  const folders = foldersIn(android);
  const run = (attempt: number, args: readonly string[]): Attempt => {
    const status = gradle(args);
    const tried = resultsIn(folders.results);
    for (const test of tried) say(triedLine(test, attempt));
    return { status, tried };
  };

  let first = run(1, asked);
  if (testedNothing(first)) {
    // Maven Central has refused the test runner's own libraries with a 429 (Android Screens run 49772490865).
    say(
      `::warning title=${title}::Gradle ended in ${first.status} before any test ran; running it once more in ${BEFORE_GRADLE_AGAIN_SECONDS} seconds`,
    );
    wait(BEFORE_GRADLE_AGAIN_SECONDS);
    first = run(1, asked);
    if (testedNothing(first)) {
      say(`::error title=${title}::Gradle ended in ${first.status} twice before any test ran`);
      return first.status;
    }
  }
  if (first.status === 0) return 0;
  const failed = first.tried.filter((test) => test.ended === "failed");
  if (failed.length === 0) {
    say(
      `::error title=${title}::Gradle ended in ${first.status} and its results name no failed test, so none is run again`,
    );
    return first.status;
  }

  setAside(folders);
  const second = run(2, [
    ...asked.filter((arg) => !SHARD_ARGUMENT.test(arg)),
    `-Pandroid.testInstrumentationRunnerArguments.class=${failed.map((test) => test.test).join(",")}`,
  ]);
  putBack(folders);
  return verdict(title, secondTry(failed, second.tried), second.status, say);
}

function verdict(
  title: string,
  { passedAgain, failedTwice }: SecondTry,
  status: number,
  say: (line: string) => void,
): number {
  if (passedAgain.length > 0)
    say(`::warning title=${title}::Failed, then passed when run once more: ${passedAgain.join(" ")}`);
  if (failedTwice.length === 0) return status;
  say(`::error title=${title}::Failed twice: ${failedTwice.join(" ")}`);
  return 1;
}
