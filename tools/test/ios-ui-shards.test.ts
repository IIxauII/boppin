import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { onlyTestingArgs } from "../ios-ui-shards.ts";
import { shardProblems } from "./ios-ui-shards-check.ts";

const SWIFT = `
final class ScreensTests: XCTestCase {
    @MainActor func testAlpha() {}
    @MainActor func testBeta() throws {}
    func testGamma() async throws {}
    @MainActor func testSafariFlow() throws {}
    @MainActor func testSecondSafariFlow() throws {}
    private func testHelper() {}
    static func testStaticHelper() {}
}
`;

const SHARDS = [["testAlpha", "testBeta"], ["testGamma"]] as const;

const WORKFLOW = `
      matrix:
        include: >-
          \${{ fromJSON(github.event.label.name == 'screens'
          && '[{"name":"ui-tests-1","services":"off","screens":"no","shard":1},{"name":"ui-tests-2","services":"off","screens":"no","shard":2}]'
          || '[{"name":"largest-text","text":"largest"},{"name":"safari","safari":"only","services":"for-safari"}]') }}
      LEAVE_FOR_SAFARI: >-
        testSafariFlow
        testSecondSafariFlow
      DEVELOPER_DIR: /Applications/Xcode_27.2.app/Contents/Developer
`;

const UI_TEST_FILES = {
  "ScreensTests.swift": SWIFT,
  "LiveTests.swift": "final class LiveTests: XCTestCase { func testLiveOnly() {} }",
  "Helpers.swift": "extension XCTestCase { func helper() {} }",
};

describe("iOS UI test shard -only-testing arguments", () => {
  it("returns -only-testing flags for each test in the requested 1-based shard", () => {
    expect(onlyTestingArgs(1, SWIFT, SHARDS)).toEqual([
      "-only-testing:UITests/ScreensTests/testAlpha",
      "-only-testing:UITests/ScreensTests/testBeta",
    ]);
    expect(onlyTestingArgs(2, SWIFT, SHARDS)).toEqual(["-only-testing:UITests/ScreensTests/testGamma"]);
  });

  it("rejects out-of-range or non-integer shard numbers", () => {
    expect(() => onlyTestingArgs(0, SWIFT, SHARDS)).toThrow(/shard/iu);
    expect(() => onlyTestingArgs(3, SWIFT, SHARDS)).toThrow(/shard/iu);
    expect(() => onlyTestingArgs(1.5, SWIFT, SHARDS)).toThrow(/shard/iu);
    expect(() => onlyTestingArgs(Number.NaN, SWIFT, SHARDS)).toThrow(/shard/iu);
  });

  it("rejects a shard that names a test absent from ScreensTests.swift", () => {
    expect(() => onlyTestingArgs(1, SWIFT, [["testMissing"]])).toThrow(/testMissing/u);
  });
});

const checkShards = (shards: readonly (readonly string[])[]) =>
  shardProblems({ uiTestFiles: UI_TEST_FILES, workflow: WORKFLOW, shards });

describe("iOS UI test shard coverage checks", () => {
  it("reports no problems when shards cover every non-Safari test once and match the workflow matrix", () => {
    expect(checkShards(SHARDS)).toEqual([]);
  });

  it("fails when a non-Safari test is missing from every shard", () => {
    expect(checkShards([["testAlpha"], ["testBeta"]])).toEqual([expect.stringContaining("testGamma")]);
  });

  it("fails when a test is duplicated across or within shards", () => {
    expect(
      checkShards([
        ["testAlpha", "testBeta"],
        ["testBeta", "testGamma"],
      ]),
    ).toEqual([expect.stringContaining("testBeta")]);
    expect(
      checkShards([
        ["testAlpha", "testAlpha"],
        ["testBeta", "testGamma"],
      ]),
    ).toEqual([expect.stringContaining("testAlpha")]);
  });

  it("fails when a shard includes a Safari test or an unknown test", () => {
    expect(
      checkShards([
        ["testAlpha", "testSafariFlow"],
        ["testBeta", "testGamma"],
      ]),
    ).toEqual([expect.stringContaining("testSafariFlow")]);
    expect(
      checkShards([
        ["testAlpha", "testGhost"],
        ["testBeta", "testGamma"],
      ]),
    ).toEqual([expect.stringContaining("testGhost")]);
  });
});

describe("iOS UI test shard workflow and suite checks", () => {
  it("fails when another non-LiveTests file in ios/UITests declares a test method", () => {
    const problems = shardProblems({
      uiTestFiles: {
        ...UI_TEST_FILES,
        "Sub/ExtraTests.swift": "final class ExtraTests: XCTestCase { func testSneaky() {} }",
      },
      workflow: WORKFLOW,
      shards: SHARDS,
    });
    expect(problems).toEqual([expect.stringContaining("Sub/ExtraTests.swift")]);
  });

  it("fails when the workflow matrix shards or job names are mismatched or duplicated", () => {
    const missingShard = WORKFLOW.replace(',{"name":"ui-tests-2","services":"off","screens":"no","shard":2}', "");
    expect(shardProblems({ uiTestFiles: UI_TEST_FILES, workflow: missingShard, shards: SHARDS })).toEqual([
      expect.stringContaining("shard"),
    ]);
    const badName = WORKFLOW.replace('"ui-tests-2"', '"other-2"');
    expect(shardProblems({ uiTestFiles: UI_TEST_FILES, workflow: badName, shards: SHARDS })).toEqual([
      expect.stringContaining("ui-tests-<n>"),
    ]);
  });

  it("fails when the workflow exceeds the 4-slot macOS concurrency budget", () => {
    const tooManyShards = WORKFLOW.replace(
      '{"name":"ui-tests-2","services":"off","screens":"no","shard":2}',
      '{"name":"ui-tests-2","shard":2},{"name":"ui-tests-3","shard":3},{"name":"ui-tests-4","shard":4}',
    );
    const fourShards = [["testAlpha"], ["testBeta"], ["testGamma"], ["testDelta"]];
    const fourSwift = SWIFT.replace("private func testHelper() {}", "func testDelta() {}\n");
    const problems = shardProblems({
      uiTestFiles: { ...UI_TEST_FILES, "ScreensTests.swift": fourSwift },
      workflow: tooManyShards,
      shards: fourShards,
    });
    expect(problems).toEqual([expect.stringContaining("macOS")]);
  });
});

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

it("the repo's iOS UI test shards cover every non-Safari test in ios/UITests exactly once", () => {
  const uiTestsDir = `${ROOT}ios/UITests/`;
  const uiTestFiles = Object.fromEntries(
    readdirSync(uiTestsDir, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".swift"))
      .map((file) => [file, readFileSync(`${uiTestsDir}${file}`, "utf8")]),
  );
  const workflow = readFileSync(`${ROOT}.github/workflows/ios-screens.yml`, "utf8");
  expect(shardProblems({ uiTestFiles, workflow })).toEqual([]);
});
