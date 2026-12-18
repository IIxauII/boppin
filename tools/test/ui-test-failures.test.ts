import { describe, expect, it } from "vitest";
import { countJob, type JobCount, junitTests, tableLines, testRuns, triedLine } from "../ui-test-failures.ts";

// Lines as a job's log holds them: GitHub's time in front, the workflow's own script repeated in colour.
const stamped = (lines: string[]) => lines.map((line) => `2026-12-06T20:27:57.0284350Z ${line}`).join("\n");
const SCRIPT = [
  `\u001B[36;1mended() { grep -o -E "$1" "$OUT/xcodebuild.log" | grep -o -E "test[A-Za-z0-9_]+" | sort -u || true; }\u001B[0m`,
  `\u001B[36;1magain="$(comm -12 <(ended "Test Case '[^']+' failed|Restarting after unexpected exit, crash, or test timeout in [^;]+") <(ended "Test Case '[^']+' passed") | xargs)"\u001B[0m`,
];
// A test is named as the table names it, `Class.method`, and written here as xcodebuild's log has it.
const inLog = (test: string) => `UITests.${test.replace(".", " ")}`;
const started = (test: string, iteration?: number) =>
  `Test Case '-[${inLog(test)}]' started${iteration === undefined ? "." : ` (Iteration ${iteration} of 2).`}`;
const ended = (test: string, how: string) => `Test Case '-[${inLog(test)}]' ${how} (61.412 seconds).`;
const said = (test: string, what: string) =>
  `/Users/runner/work/boppin/boppin/ios/UITests/ScreensTests.swift:350: error: -[${inLog(test)}] : ${what}`;

describe("a job's log", () => {
  it("names each test and how it ended, in the order they ran", () => {
    const log = stamped([
      ...SCRIPT,
      "Test Suite 'ScreensTests' started at 2026-12-06 20:27:56.171.",
      started("ScreensTests.testThePasteBoxEmpty"),
      "    t =     0.00s Start Test at 2026-12-06 20:35:56.730",
      ended("ScreensTests.testThePasteBoxEmpty", "passed"),
      started("ScreensTests.testTheMakersBopPage"),
      said("ScreensTests.testTheMakersBopPage", "XCTAssertTrue failed - the cover didn't load"),
      ended("ScreensTests.testTheMakersBopPage", "failed"),
      started("ScreensTests.testSettingsSetsAndClearsTheSavedMusicApp"),
      "/Users/runner/work/boppin/boppin/ios/UITests/ScreensTests.swift:41: -[UITests.ScreensTests testSettingsSetsAndClearsTheSavedMusicApp] : Test skipped - Settings is left out",
      ended("ScreensTests.testSettingsSetsAndClearsTheSavedMusicApp", "skipped"),
      "Test Suite 'ScreensTests' failed at 2026-12-06 20:42:59.379.",
    ]);
    expect(testRuns(log)).toEqual([
      { test: "ScreensTests.testThePasteBoxEmpty", outcome: "passed", reasons: [] },
      {
        test: "ScreensTests.testTheMakersBopPage",
        outcome: "failed",
        reasons: ["XCTAssertTrue failed - the cover didn't load"],
      },
      { test: "ScreensTests.testSettingsSetsAndClearsTheSavedMusicApp", outcome: "skipped", reasons: [] },
    ]);
  });

  it("reads nothing from a log with no test", () => {
    expect(testRuns(stamped(SCRIPT))).toEqual([]);
  });
});

describe("a test that ran more than once in a job's log", () => {
  it("tells a test that failed, then passed when run once more, from one that failed twice", () => {
    const log = stamped([
      started("ScreensTests.testAClaimedLinkWithNoConnection", 1),
      said(
        "ScreensTests.testAClaimedLinkWithNoConnection",
        'XCTAssertTrue failed - no "No connection" for a read with no answer',
      ),
      ended("ScreensTests.testAClaimedLinkWithNoConnection", "failed"),
      started("ScreensTests.testAClaimedLinkWithNoConnection", 2),
      ended("ScreensTests.testAClaimedLinkWithNoConnection", "passed"),
      started("ScreensTests.testTheMakersBopPage", 1),
      said("ScreensTests.testTheMakersBopPage", "XCTAssertTrue failed - the cover didn't load"),
      ended("ScreensTests.testTheMakersBopPage", "failed"),
      started("ScreensTests.testTheMakersBopPage", 2),
      said("ScreensTests.testTheMakersBopPage", "XCTAssertTrue failed - the cover didn't load"),
      ended("ScreensTests.testTheMakersBopPage", "failed"),
      started("ScreensTests.testThePasteBoxEmpty", 1),
      ended("ScreensTests.testThePasteBoxEmpty", "passed"),
    ]);
    expect(testRuns(log).map((run) => [run.test, run.outcome, run.reasons.length])).toEqual([
      ["ScreensTests.testAClaimedLinkWithNoConnection", "passed-again", 1],
      ["ScreensTests.testTheMakersBopPage", "failed", 2],
      ["ScreensTests.testThePasteBoxEmpty", "passed", 0],
    ]);
  });

  it("counts a test of a later pass in the same log as a run of its own, not as run once more", () => {
    const log = stamped([
      started("ScreensTests.testThePasteBoxEmpty"),
      ended("ScreensTests.testThePasteBoxEmpty", "failed"),
      "** TEST EXECUTE FAILED **",
      started("ScreensTests.testThePasteBoxEmpty"),
      ended("ScreensTests.testThePasteBoxEmpty", "passed"),
    ]);
    expect(testRuns(log).map((run) => run.outcome)).toEqual(["failed", "passed"]);
  });
});

describe("a failure in a job's log", () => {
  it("counts a test that never ended as failed", () => {
    const log = stamped([
      started("ScreensTests.testThePasteBoxEmpty", 1),
      "##[error]The action 'UI tests' has timed out after 14 minutes.",
    ]);
    expect(testRuns(log)).toEqual([{ test: "ScreensTests.testThePasteBoxEmpty", outcome: "failed", reasons: [] }]);
  });

  it("cuts a long message short, so the same failure reads the same from run to run", () => {
    const tapped = (pid: number) =>
      said(
        "ScreensTests.testThePasteBoxEmpty",
        `Failed to tap Button (First Match): No matches found for first query match sequence: \`Descendants matching type Button\`, given input App element pid: ${pid}`,
      );
    const [first, second] =
      testRuns(
        stamped([
          started("ScreensTests.testThePasteBoxEmpty"),
          tapped(8122),
          tapped(16582),
          ended("ScreensTests.testThePasteBoxEmpty", "failed"),
        ]),
      )[0]?.reasons ?? [];
    expect(first).toHaveLength(100);
    expect(second).toBe(first);
  });
});

describe("an Android job's log", () => {
  const tried = (test: string, ended: "passed" | "failed" | "skipped", attempt: number, reason = "") =>
    triedLine({ test: `de.boppin.${test.replace(".", "#")}`, ended, reason }, attempt);

  it("reads each try's line, the second try continuing the test's run", () => {
    const log = stamped([
      tried("ScreensTest.thePasteBoxEmpty", "passed", 1),
      tried("ScreensTest.theBopPage", "failed", 1, "java.lang.AssertionError: the cover didn't load"),
      tried("ShareFlowTest.theSecondShareSheet", "failed", 1, "the sheet didn't open"),
      tried("ScreensTest.theSettings", "skipped", 1),
      tried("ScreensTest.theBopPage", "passed", 2),
      tried("ShareFlowTest.theSecondShareSheet", "failed", 2, "the sheet didn't open"),
    ]);
    expect(testRuns(log)).toEqual([
      { test: "ScreensTest.thePasteBoxEmpty", outcome: "passed", reasons: [] },
      {
        test: "ScreensTest.theBopPage",
        outcome: "passed-again",
        reasons: ["java.lang.AssertionError: the cover didn't load"],
      },
      {
        test: "ShareFlowTest.theSecondShareSheet",
        outcome: "failed",
        reasons: ["the sheet didn't open", "the sheet didn't open"],
      },
      { test: "ScreensTest.theSettings", outcome: "skipped", reasons: [] },
    ]);
  });
});

describe("Gradle's JUnit results", () => {
  it("name each test by class and method, with how it ended and the first line of a failure", () => {
    const xml = `<?xml version='1.0' encoding='UTF-8' ?>
<testsuite name="Pixel_9(AVD) - 17" tests="4" failures="1" errors="0" skipped="1" time="12.3" hostname="localhost">
  <properties><property name="device" value="Pixel_9(AVD) - 17" /></properties>
  <testcase name="thePasteBoxEmpty" classname="de.boppin.ScreensTest" time="3.2" />
  <testcase name="theBopPage" classname="de.boppin.ScreensTest" time="4.5">
    <failure>
java.lang.AssertionError: android-bop-page fails 1 accessibility check(s): &lt;TextContrastCheck&gt; on &quot;Title&quot; &amp; more
\tat de.boppin.ScreensTest.theBopPage(ScreensTest.kt:120)</failure>
  </testcase>
  <testcase name="theSettings" classname="de.boppin.ScreensTest" time="0.0"><skipped /></testcase>
  <testcase name="aShare" classname="de.boppin.ShareFlowTest" time="1.0"><error message="Process crashed." /></testcase>
</testsuite>`;
    expect(junitTests(xml)).toEqual([
      { test: "de.boppin.ScreensTest#thePasteBoxEmpty", ended: "passed", reason: "" },
      {
        test: "de.boppin.ScreensTest#theBopPage",
        ended: "failed",
        reason:
          'java.lang.AssertionError: android-bop-page fails 1 accessibility check(s): <TextContrastCheck> on "Title" & more',
      },
      { test: "de.boppin.ScreensTest#theSettings", ended: "skipped", reason: "" },
      { test: "de.boppin.ShareFlowTest#aShare", ended: "failed", reason: "Process crashed." },
    ]);
  });
});

const failing = stamped([
  started("ScreensTests.testTheMakersBopPage", 1),
  said("ScreensTests.testTheMakersBopPage", "XCTAssertTrue failed - the cover didn't load"),
  ended("ScreensTests.testTheMakersBopPage", "failed"),
  started("ScreensTests.testTheMakersBopPage", 2),
  said("ScreensTests.testTheMakersBopPage", "Failed to launch boppin: Timed out attempting to launch app."),
  ended("ScreensTests.testTheMakersBopPage", "failed"),
  started("ScreensTests.testThePasteBoxEmpty", 1),
  said("ScreensTests.testThePasteBoxEmpty", "XCTAssertTrue failed - no wordmark on the launch screen"),
  ended("ScreensTests.testThePasteBoxEmpty", "failed"),
  started("ScreensTests.testThePasteBoxEmpty", 2),
  ended("ScreensTests.testThePasteBoxEmpty", "passed"),
  started("ScreensTests.testAClaimedLinkToAMissingBop", 1),
  ended("ScreensTests.testAClaimedLinkToAMissingBop", "skipped"),
]);
const passing = stamped([
  started("ScreensTests.testTheMakersBopPage", 1),
  said("ScreensTests.testTheMakersBopPage", "XCTAssertTrue failed - the cover didn't load"),
  ended("ScreensTests.testTheMakersBopPage", "failed"),
  started("ScreensTests.testTheMakersBopPage", 2),
  ended("ScreensTests.testTheMakersBopPage", "passed"),
  started("ScreensTests.testThePasteBoxEmpty", 1),
  ended("ScreensTests.testThePasteBoxEmpty", "passed"),
]);
function counted(...logs: string[]): JobCount {
  const count: JobCount = { jobs: 0, tests: new Map() };
  for (const log of logs) countJob(count, log);
  return count;
}

describe("the count of a job over many runs", () => {
  it("adds up, per test, how often it ran, failed, and failed then passed, leaving out a skipped one", () => {
    const count = counted(failing, passing, passing);
    expect(count.jobs).toBe(3);
    expect(count.tests.get("ScreensTests.testTheMakersBopPage")).toMatchObject({ ran: 3, failed: 1, passedAgain: 2 });
    expect(count.tests.get("ScreensTests.testThePasteBoxEmpty")).toMatchObject({ ran: 3, failed: 0, passedAgain: 1 });
    expect(count.tests.has("ScreensTests.testAClaimedLinkToAMissingBop")).toBe(false);
  });

  it("lists the tests that failed, most failures first, with what they said most often", () => {
    expect(tableLines("screens (ipad, iPad (A16))", counted(failing, passing, passing))).toEqual([
      "screens (ipad, iPad (A16)): 3 jobs, failed | failed, then passed | ran",
      "    1 |   2 |   3  ScreensTests.testTheMakersBopPage",
      "        3 x XCTAssertTrue failed - the cover didn't load",
      "        1 x Failed to launch boppin: Timed out attempting to launch app.",
      "    0 |   1 |   3  ScreensTests.testThePasteBoxEmpty",
      "        1 x XCTAssertTrue failed - no wordmark on the launch screen",
    ]);
  });

  it("says so when no test failed", () => {
    const passed = stamped([
      started("ScreensTests.testThePasteBoxEmpty"),
      ended("ScreensTests.testThePasteBoxEmpty", "passed"),
    ]);
    expect(tableLines("dark-1", counted(passed))).toEqual(["dark-1: 1 job, no test failed"]);
  });
});
