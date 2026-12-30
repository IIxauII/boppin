import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BEFORE_GRADLE_AGAIN_SECONDS, testsWithSecondTry } from "../second-try.ts";

const RESULTS = "app/build/outputs/androidTest-results/connected/debug";
const PICTURES =
  "app/build/outputs/connected_android_test_additional_output/debugAndroidTest/connected/Pixel_9(AVD) - 17";
const REPORT = "app/build/reports/androidTests/connected/debug";

const passed = (method: string) => `<testcase name="${method}" classname="de.boppin.ScreensTest" time="1.2" />`;
const failed = (method: string) =>
  `<testcase name="${method}" classname="de.boppin.ScreensTest" time="3.4"><failure>java.lang.AssertionError: no &quot;Paste&quot; box
\tat de.boppin.ScreensTest.${method}(ScreensTest.kt:80)</failure></testcase>`;

interface Try {
  readonly status: number;
  readonly cases: readonly string[];
  readonly pictures: Readonly<Record<string, string>>;
}

let android: string;
beforeEach(() => {
  android = mkdtempSync(join(tmpdir(), "second-try-"));
});
afterEach(() => {
  rmSync(android, { recursive: true, force: true });
});

function write(file: string, text: string): void {
  mkdirSync(dirname(join(android, file)), { recursive: true });
  writeFileSync(join(android, file), text);
}

function triedWith(initial: readonly string[], ...tries: readonly Try[]) {
  const asked: (readonly string[])[] = [];
  const said: string[] = [];
  const waited: { seconds: number; beforeTry: number }[] = [];
  const status = testsWithSecondTry(
    android,
    "Screens",
    initial,
    (args) => {
      asked.push(args);
      const now = tries[asked.length - 1];
      if (now === undefined) throw new Error("Gradle ran once too often");
      for (const folder of [RESULTS, PICTURES, REPORT]) rmSync(join(android, folder), { recursive: true, force: true });
      if (now.cases.length > 0)
        write(`${RESULTS}/TEST-Pixel_9(AVD) - 17-_app-.xml`, `<testsuite>${now.cases.join("")}</testsuite>`);
      for (const [name, picture] of Object.entries(now.pictures)) write(`${PICTURES}/${name}`, picture);
      write(`${REPORT}/index.html`, `try ${asked.length}`);
      return now.status;
    },
    (line) => {
      said.push(line);
    },
    (seconds) => {
      waited.push({ seconds, beforeTry: asked.length + 1 });
    },
  );
  const read = (file: string) =>
    existsSync(join(android, file)) ? readFileSync(join(android, file), "utf8") : undefined;
  return { status, asked, said, read, waited };
}

const tried = (...tries: readonly Try[]) => triedWith([], ...tries);

describe("the Android UI tests with a second try", () => {
  it("runs them once when every test passes", () => {
    const { status, asked, said, waited } = tried({ status: 0, cases: [passed("thePasteBoxEmpty")], pictures: {} });
    expect(status).toBe(0);
    expect(asked).toEqual([[]]);
    expect(waited).toEqual([]);
    expect(said).toEqual(["UI test de.boppin.ScreensTest#thePasteBoxEmpty passed on try 1"]);
  });

  it("runs a failed test once more, passes when it passes then, and names it in a warning", () => {
    const { status, asked, said, read } = tried(
      {
        status: 1,
        cases: [passed("thePasteBoxEmpty"), failed("theBopPage")],
        pictures: { "android-paste-box.png": "first", "android-bop-page.png": "first" },
      },
      { status: 0, cases: [passed("theBopPage")], pictures: { "android-bop-page.png": "second" } },
    );
    expect(status).toBe(0);
    expect(asked).toEqual([
      [],
      ["-Pandroid.testInstrumentationRunnerArguments.class=de.boppin.ScreensTest#theBopPage"],
    ]);
    expect(said).toEqual([
      "UI test de.boppin.ScreensTest#thePasteBoxEmpty passed on try 1",
      'UI test de.boppin.ScreensTest#theBopPage failed on try 1: java.lang.AssertionError: no "Paste" box',
      "UI test de.boppin.ScreensTest#theBopPage passed on try 2",
      "::warning title=Screens::Failed, then passed when run once more: ScreensTest.theBopPage",
    ]);
    expect(read(`${PICTURES}/android-paste-box.png`)).toBe("first");
    expect(read(`${PICTURES}/android-bop-page.png`)).toBe("second");
    expect(read(`${REPORT}/index.html`)).toBe("try 2");
    expect(read("app/build/reports/androidTests/connected/first-try/debug/index.html")).toBe("try 1");
  });
});

describe("sharded Android UI tests with a second try", () => {
  it("drops the shard arguments on a second try so a failed test isn't skipped by its shard index", () => {
    const initial = [
      "-Pboppin.apiBase=http://10.0.2.2:8787",
      "-Pandroid.testInstrumentationRunnerArguments.theme=light",
      "-Pandroid.testInstrumentationRunnerArguments.numShards=4",
      "-Pandroid.testInstrumentationRunnerArguments.shardIndex=2",
      "-Pandroid.testInstrumentationRunnerArguments.annotation=de.boppin.LargestText",
    ];
    const { status, asked } = triedWith(
      initial,
      { status: 1, cases: [failed("theBopPage")], pictures: {} },
      { status: 0, cases: [passed("theBopPage")], pictures: {} },
    );
    expect(status).toBe(0);
    expect(asked).toEqual([
      initial,
      [
        "-Pboppin.apiBase=http://10.0.2.2:8787",
        "-Pandroid.testInstrumentationRunnerArguments.theme=light",
        "-Pandroid.testInstrumentationRunnerArguments.annotation=de.boppin.LargestText",
        "-Pandroid.testInstrumentationRunnerArguments.class=de.boppin.ScreensTest#theBopPage",
      ],
    ]);
  });
});

describe("an Android UI test that doesn't pass its second try", () => {
  it("fails on a test that fails twice, and still names one that passed then", () => {
    const { status, said } = tried(
      { status: 1, cases: [failed("thePasteBoxEmpty"), failed("theBopPage")], pictures: {} },
      { status: 1, cases: [failed("thePasteBoxEmpty"), passed("theBopPage")], pictures: {} },
    );
    expect(status).toBe(1);
    expect(said.slice(-2)).toEqual([
      "::warning title=Screens::Failed, then passed when run once more: ScreensTest.theBopPage",
      "::error title=Screens::Failed twice: ScreensTest.thePasteBoxEmpty",
    ]);
  });

  it("counts a test the second try didn't run as failed twice", () => {
    const { status, said } = tried(
      { status: 1, cases: [failed("theBopPage")], pictures: {} },
      { status: 1, cases: [], pictures: {} },
    );
    expect(status).toBe(1);
    expect(said.at(-1)).toBe("::error title=Screens::Failed twice: ScreensTest.theBopPage");
  });
});

describe("Gradle failing with no failed test", () => {
  it("runs nothing again when Gradle failed after its tests with no failed test in its results", () => {
    const { status, asked, said } = tried({ status: 1, cases: [passed("thePasteBoxEmpty")], pictures: {} });
    expect(status).toBe(1);
    expect(asked).toHaveLength(1);
    expect(said.at(-1)).toBe(
      "::error title=Screens::Gradle ended in 1 and its results name no failed test, so none is run again",
    );
  });

  it("runs Gradle once more, after the wait it has in common with the build, when it ended before any test ran, and goes on from there", () => {
    const initial = [
      "-Pandroid.testInstrumentationRunnerArguments.numShards=4",
      "-Pandroid.testInstrumentationRunnerArguments.shardIndex=1",
    ];
    const { status, asked, said, waited } = triedWith(
      initial,
      { status: 1, cases: [], pictures: {} },
      { status: 1, cases: [passed("thePasteBoxEmpty"), failed("theBopPage")], pictures: {} },
      { status: 0, cases: [passed("theBopPage")], pictures: {} },
    );
    expect(status).toBe(0);
    expect(asked).toEqual([
      initial,
      initial,
      ["-Pandroid.testInstrumentationRunnerArguments.class=de.boppin.ScreensTest#theBopPage"],
    ]);
    expect(said[0]).toBe(
      `::warning title=Screens::Gradle ended in 1 before any test ran; running it once more in ${BEFORE_GRADLE_AGAIN_SECONDS} seconds`,
    );
    expect(waited).toEqual([{ seconds: BEFORE_GRADLE_AGAIN_SECONDS, beforeTry: 2 }]);
    expect(said.at(-1)).toBe("::warning title=Screens::Failed, then passed when run once more: ScreensTest.theBopPage");
  });

  it("fails when Gradle ends twice before any test ran", () => {
    const { status, asked, said } = tried(
      { status: 1, cases: [], pictures: {} },
      { status: 1, cases: [], pictures: {} },
    );
    expect(status).toBe(1);
    expect(asked).toEqual([[], []]);
    expect(said.at(-1)).toBe("::error title=Screens::Gradle ended in 1 twice before any test ran");
  });
});
