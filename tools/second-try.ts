// The Android workflows' second try of a failed UI test (tools/android-ui-tests.ts runs it), as the iOS workflows'
// xcodebuild -retry-tests-on-failure runs one.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { junitTests, secondTry, type SecondTry, type Tried, triedLine } from "./ui-test-failures.ts";

/** Runs connectedDebugAndroidTest with the workflow's arguments and these, and gives Gradle's exit status. */
export type Gradle = (only: readonly string[]) => number;

// As long as the workflows' build step (tools/android-debug-build.sh) waits between its tries: Maven Central's 429 has
// come back 9 s after one.
export const BEFORE_GRADLE_AGAIN_SECONDS = Number(
  readFileSync(new URL("./gradle-again-seconds.txt", import.meta.url), "utf8"),
);

interface Attempt {
  readonly status: number;
  readonly tried: readonly Tried[];
}

/** Where Gradle leaves what a try gave, and where the first try's is set aside. */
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

/**
 * Runs the UI tests of the Android folder `android`, then once more each test that failed, and gives the exit status:
 * 0 when every test passed, at once or on its second try. A test that passed only then is named in a warning titled
 * `title`, also when another failed twice. Each try says how each test ended, for tools/count-ui-test-failures.ts.
 * Gradle empties its results, pictures and report before each run, so the first try's are set aside and put back
 * beside the second's: a picture the second try took again replaces the first try's, and the first try's report goes
 * in the report's first-try/.
 */
export function testsWithSecondTry(
  android: string,
  title: string,
  gradle: Gradle,
  say: (line: string) => void,
  wait: (seconds: number) => void,
): number {
  const folders = foldersIn(android);
  const run = (attempt: number, only: readonly string[]): Attempt => {
    const status = gradle(only);
    const tried = resultsIn(folders.results);
    for (const test of tried) say(triedLine(test, attempt));
    return { status, tried };
  };

  let first = run(1, []);
  if (testedNothing(first)) {
    // Nothing was tested, as when Maven Central refused the test runner's own libraries with a 429 before the first test
    // (Android Screens run 49772490865): Gradle runs once more, as the build step gets three tries.
    say(
      `::warning title=${title}::Gradle ended in ${first.status} before any test ran; running it once more in ${BEFORE_GRADLE_AGAIN_SECONDS} seconds`,
    );
    wait(BEFORE_GRADLE_AGAIN_SECONDS);
    first = run(1, []);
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
