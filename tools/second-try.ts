// The Android workflows' second try of a failed UI test (tools/android-ui-tests.ts runs it), as the iOS workflows'
// xcodebuild -retry-tests-on-failure runs one.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { junitTests, secondTry, type Tried, triedLine } from "./ui-test-failures.ts";

/** Runs connectedDebugAndroidTest with the workflow's arguments and these, and gives Gradle's exit status. */
export type Gradle = (only: string[]) => number;

// As long as the workflows' build step (tools/android-debug-build.sh) waits between its tries: Maven Central's 429 has
// come back 9 s after one.
export const BEFORE_GRADLE_AGAIN_SECONDS = Number(
  readFileSync(new URL("./gradle-again-seconds.txt", import.meta.url), "utf8"),
);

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
  const results = join(android, "app/build/outputs/androidTest-results/connected");
  const pictures = join(android, "app/build/outputs/connected_android_test_additional_output");
  const report = join(android, "app/build/reports/androidTests/connected");
  const firstTry = join(android, "app/build/first-try");

  const run = (attempt: number, only: string[]): { status: number; tried: Tried[] } => {
    const status = gradle(only);
    const files = existsSync(results)
      ? readdirSync(results, { recursive: true, encoding: "utf8" }).filter((file) =>
          /(^|\/)TEST-[^/]*\.xml$/.test(file),
        )
      : [];
    const tried = files.flatMap((file) => junitTests(readFileSync(join(results, file), "utf8")));
    for (const test of tried) say(triedLine(test, attempt));
    return { status, tried };
  };

  let first = run(1, []);
  if (first.status !== 0 && first.tried.length === 0) {
    // Nothing was tested, as when Maven Central refused the test runner's own libraries with a 429 before the first test
    // (Android Screens run 49772490865): Gradle runs once more, as the build step gets three tries.
    say(
      `::warning title=${title}::Gradle ended in ${first.status} before any test ran; running it once more in ${BEFORE_GRADLE_AGAIN_SECONDS} seconds`,
    );
    wait(BEFORE_GRADLE_AGAIN_SECONDS);
    first = run(1, []);
    if (first.status !== 0 && first.tried.length === 0) {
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

  rmSync(firstTry, { recursive: true, force: true });
  mkdirSync(firstTry, { recursive: true });
  for (const [folder, name] of [
    [results, "results"],
    [pictures, "pictures"],
    [report, "report"],
  ] as const) {
    if (existsSync(folder)) renameSync(folder, join(firstTry, name));
  }

  const second = run(2, [
    `-Pandroid.testInstrumentationRunnerArguments.class=${failed.map((test) => test.test).join(",")}`,
  ]);
  if (existsSync(join(firstTry, "pictures")))
    cpSync(join(firstTry, "pictures"), pictures, { recursive: true, force: false });
  if (existsSync(join(firstTry, "report"))) {
    mkdirSync(report, { recursive: true });
    renameSync(join(firstTry, "report"), join(report, "first-try"));
  }

  const { passedAgain, failedTwice } = secondTry(failed, second.tried);
  if (passedAgain.length > 0)
    say(`::warning title=${title}::Failed, then passed when run once more: ${passedAgain.join(" ")}`);
  if (failedTwice.length > 0) {
    say(`::error title=${title}::Failed twice: ${failedTwice.join(" ")}`);
    return 1;
  }
  return second.status;
}
