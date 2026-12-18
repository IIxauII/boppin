import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { type Repo, scenarioProblems } from "../scenarios.ts";

function repo(files: Readonly<Record<string, string>>): Repo {
  return {
    list: (folder) => [
      ...new Set(
        Object.keys(files)
          .filter((path) => path.startsWith(`${folder}/`))
          .map((path) => path.slice(folder.length + 1).split("/")[0] ?? ""),
      ),
    ],
    read: (path) => files[path] ?? null,
  };
}

const CASES = JSON.stringify({ rule: "r", cases: [{ builds: ["website", "ios"], text: "a" }] });
const TESTS = {
  "website/test/a.test.ts": 'it("reads the cases", () => {});',
  "ios/Tests/A.swift": "@Test func readsTheCases() {}",
};
const list = (...scenarios: readonly unknown[]) => JSON.stringify({ about: "a", scenarios });
const whole = {
  scenario: "A case",
  builds: ["website", "ios"],
  cases: ["a.json"],
  tests: { website: "website/test/a.test.ts#reads the cases", ios: "ios/Tests/A.swift#readsTheCases" },
  gaps: {},
};

describe("the scenario lists", () => {
  it("are whole when each build has a test or a gap", () => {
    expect(
      scenarioProblems(repo({ "libs/paste/cases/a.json": CASES, "libs/paste/scenarios.json": list(whole), ...TESTS })),
    ).toEqual([]);
    const gap = { ...whole, tests: { website: whole.tests.website }, gaps: { ios: "no harness for it yet" } };
    expect(
      scenarioProblems(repo({ "libs/paste/cases/a.json": CASES, "libs/paste/scenarios.json": list(gap), ...TESTS })),
    ).toEqual([]);
  });

  it("fail on a build with neither a test nor a gap", () => {
    const missing = { ...whole, tests: { website: whole.tests.website } };
    expect(
      scenarioProblems(
        repo({ "libs/paste/cases/a.json": CASES, "libs/paste/scenarios.json": list(missing), ...TESTS }),
      ),
    ).toEqual(['libs/paste/scenarios.json, "A case": no test for ios, and no gap written down']);
  });

  it("fail on a test that isn't there", () => {
    const wrong = { ...whole, tests: { ...whole.tests, ios: "ios/Tests/A.swift#readsTheOtherCases" } };
    expect(
      scenarioProblems(repo({ "libs/paste/cases/a.json": CASES, "libs/paste/scenarios.json": list(wrong), ...TESTS })),
    ).toEqual(['libs/paste/scenarios.json, "A case": ios\'s test file ios/Tests/A.swift has no "readsTheOtherCases"']);
    const gone = { ...whole, tests: { ...whole.tests, ios: "ios/Tests/B.swift#readsTheCases" } };
    expect(
      scenarioProblems(repo({ "libs/paste/cases/a.json": CASES, "libs/paste/scenarios.json": list(gone), ...TESTS })),
    ).toEqual(["libs/paste/scenarios.json, \"A case\": ios's test file ios/Tests/B.swift isn't there"]);
  });
});

describe("the scenario lists' gaps and builds", () => {
  it("fail on a gap without a why, and on a test and a gap for one build", () => {
    const empty = { ...whole, tests: { website: whole.tests.website }, gaps: { ios: " " } };
    const both = { ...whole, gaps: { ios: "why" } };
    expect(
      scenarioProblems(
        repo({ "libs/paste/cases/a.json": CASES, "libs/paste/scenarios.json": list(empty, both), ...TESTS }),
      ),
    ).toEqual([
      'libs/paste/scenarios.json, "A case": ios\'s gap says no why',
      'libs/paste/scenarios.json, "A case": both a test and a gap for ios',
    ]);
  });

  it("fail on a test for a build the scenario doesn't name", () => {
    const stray = { ...whole, builds: ["website"], tests: whole.tests };
    expect(
      scenarioProblems(
        repo({ "libs/paste/cases/a.json": CASES, "libs/paste/scenarios.json": list(stray, whole), ...TESTS }),
      ),
    ).toEqual(['libs/paste/scenarios.json, "A case": a test or gap for ios, which isn\'t one of its builds']);
  });
});

describe("the scenario lists against the rule cases", () => {
  it("fail on a case file a build follows that no scenario of that build runs", () => {
    const websiteOnly = { ...whole, builds: ["website"], tests: { website: whole.tests.website } };
    expect(
      scenarioProblems(
        repo({ "libs/paste/cases/a.json": CASES, "libs/paste/scenarios.json": list(websiteOnly), ...TESTS }),
      ),
    ).toEqual(["libs/paste/cases/a.json: no scenario in libs/paste/scenarios.json runs its cases for ios"]);
  });

  it("fail on a subject with cases and no list", () => {
    expect(scenarioProblems(repo({ "libs/paste/cases/a.json": CASES, ...TESTS }))).toEqual([
      "libs/paste/scenarios.json: missing",
    ]);
  });

  it("fail on cases that are no list, in a case file and in a scenario", () => {
    const noList = JSON.stringify({ rule: "r", cases: { builds: ["website"] } });
    const named = { ...whole, cases: "a.json" };
    expect(
      scenarioProblems(repo({ "libs/paste/cases/a.json": noList, "libs/paste/scenarios.json": list(named), ...TESTS })),
    ).toEqual([
      'libs/paste/cases/a.json: its "cases" is no list',
      'libs/paste/scenarios.json, "A case": its "cases" is no list',
    ]);
  });

  it("fail on a case with no builds, or one that isn't a build", () => {
    const cases = JSON.stringify({
      rule: "r",
      cases: [{ text: "a" }, { builds: ["web"], text: "b" }, { builds: ["ios"], text: "c" }],
    });
    const ios = { ...whole, builds: ["ios"], tests: { ios: whole.tests.ios } };
    expect(
      scenarioProblems(repo({ "libs/paste/cases/a.json": cases, "libs/paste/scenarios.json": list(ios), ...TESTS })),
    ).toEqual([
      "libs/paste/cases/a.json: case 1 names no builds, or one that isn't worker, website, ios, android",
      "libs/paste/cases/a.json: case 2 names no builds, or one that isn't worker, website, ios, android",
    ]);
  });
});

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const onDisk: Repo = {
  list: (folder) => {
    try {
      return readdirSync(ROOT + folder);
    } catch {
      return [];
    }
  },
  read: (path) => {
    try {
      return readFileSync(ROOT + path, "utf8");
    } catch {
      return null;
    }
  },
};

it("every subject's scenario list is whole, and every rule case names its builds", () => {
  expect(scenarioProblems(onDisk)).toEqual([]);
});
