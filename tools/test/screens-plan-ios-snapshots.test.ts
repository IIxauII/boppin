import { describe, expect, it } from "vitest";
import { type Job, type Lookups, planScreens, type Run } from "../screens-plan.ts";

const HEAD = "b".repeat(40);
const REFERENCES = "a".repeat(40);
const IOS_SNAPSHOT_PASSES = ["snapshots", "ui-tests"];
const SHARDED_IOS_SNAPSHOT_PASSES = ["snapshots", "ui-tests-1", "ui-tests-2"];

function iosRun(
  id: number,
  change: {
    readonly jobs?: Readonly<Record<string, string | null>>;
    readonly expired?: readonly string[];
    readonly unsaved?: readonly string[];
    readonly passes?: readonly string[];
  } = {},
): Run {
  const passes = change.passes ?? IOS_SNAPSHOT_PASSES;
  const job = (name: string, usual: string, failedSteps: readonly string[] = []): Job => {
    const changed = change.jobs?.[name];
    return { name, conclusion: changed === undefined ? usual : changed, failedSteps };
  };
  const jobs = [
    job("plan", "success"),
    ...passes.map((name) => job(name, "success")),
    job("compare", "failure", ["Compare with the references"]),
  ];
  const artifacts = passes
    .filter((name) => change.unsaved?.includes(name) !== true)
    .flatMap((name) => [
      { name: `ios-screens-pictures-${name}`, expired: change.expired?.includes(name) ?? false },
      { name: `ios-screens-${name}`, expired: false },
    ]);
  return { id, jobs, artifacts: [...artifacts, { name: "ios-screens", expired: false }] };
}

function look(onReferences: readonly Run[], onHead: readonly Run[] = []): Lookups {
  return {
    changed: () => ["ios/references.txt"],
    runsOn: (commit) => (commit === REFERENCES ? onReferences : onHead),
  };
}

describe("a Screens run's plan with a hosted snapshots pass and UI-test passes", () => {
  it("reuses a run when snapshots saved its pictures and ui-tests saved none", () => {
    const plan = planScreens("ios", HEAD, REFERENCES, look([iosRun(7, { unsaved: ["ui-tests"] })]));
    expect(plan).toMatchObject({ path: "reuse", run: 7, commit: REFERENCES });
  });

  it("reuses a run when snapshots saved its pictures and sharded ui-tests saved none", () => {
    const snapshotRun = iosRun(7, { passes: SHARDED_IOS_SNAPSHOT_PASSES, unsaved: ["ui-tests-2"] });
    const plan = planScreens("ios", HEAD, REFERENCES, look([snapshotRun]));
    expect(plan).toMatchObject({ path: "reuse", run: 7, commit: REFERENCES });
  });

  it("takes the screens in full when the snapshots pictures artifact was never saved", () => {
    const plan = planScreens("ios", HEAD, REFERENCES, look([iosRun(7, { unsaved: ["snapshots", "ui-tests"] })]));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("ios-screens-pictures-snapshots");
  });

  it("takes the screens in full when ui-tests failed", () => {
    const plan = planScreens("ios", HEAD, REFERENCES, look([iosRun(7, { jobs: { "ui-tests": "failure" } })]));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("run 7's ui-tests ended in failure");
  });

  it("takes the screens in full when a saved ui-tests pictures artifact has expired", () => {
    const plan = planScreens("ios", HEAD, REFERENCES, look([iosRun(7, { expired: ["ui-tests"] })]));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("ios-screens-pictures-ui-tests");
  });

  it("takes the screens in full after a reuse run with skipped snapshots and ui-tests failed comparison", () => {
    const failedReuse: Run = {
      id: 8,
      jobs: [
        { name: "plan", conclusion: "success", failedSteps: [] },
        { name: "snapshots", conclusion: "skipped", failedSteps: [] },
        { name: "matrix.name", conclusion: "skipped", failedSteps: [] },
        { name: "compare", conclusion: "failure", failedSteps: ["Compare with the references"] },
      ],
      artifacts: [{ name: "ios-screens", expired: false }],
    };
    const plan = planScreens("ios", HEAD, REFERENCES, look([iosRun(7, { unsaved: ["ui-tests"] })], [failedReuse]));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("run 8 compared this commit with another run's pictures and failed");
  });
});
