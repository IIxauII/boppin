import { describe, expect, it } from "vitest";
import { planScreens, type Run } from "../screens-plan.ts";
import { HEAD, look, REFERENCES, reusing, run } from "./screens-plan-fixtures.ts";

const IOS_SNAPSHOT_PASSES = ["snapshots", "ui-tests"];
const SHARDED_IOS_SNAPSHOT_PASSES = ["snapshots", "ui-tests-1", "ui-tests-2", "ui-tests-3"];

const iosSnapshotRun = (change: Parameters<typeof run>[1] = {}) =>
  run(7, { passes: IOS_SNAPSHOT_PASSES, unsaved: ["ui-tests"], ...change });

const shardedIosRun = (change: Parameters<typeof run>[1] = {}) =>
  run(7, { passes: SHARDED_IOS_SNAPSHOT_PASSES, unsaved: ["ui-tests-2"], ...change });

const planFor = (snapshotRun: Run, onHead: readonly Run[] = []) =>
  planScreens("ios", HEAD, REFERENCES, look({ onReferences: [snapshotRun], onHead }));

describe("a Screens run's plan with a hosted snapshots pass and UI-test passes", () => {
  it("reuses a run when snapshots saved its pictures and ui-tests saved none", () => {
    expect(planFor(iosSnapshotRun())).toMatchObject({ path: "reuse", run: 7, commit: REFERENCES });
  });

  it("takes the screens in full when the snapshots pictures artifact was never saved", () => {
    const plan = planFor(iosSnapshotRun({ unsaved: ["snapshots", "ui-tests"] }));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("ios-screens-pictures-snapshots");
  });

  it("takes the screens in full when ui-tests failed", () => {
    const plan = planFor(iosSnapshotRun({ jobs: { "ui-tests": "failure" } }));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("run 7's ui-tests ended in failure");
  });

  it("takes the screens in full when a saved ui-tests pictures artifact has expired", () => {
    const plan = planFor(iosSnapshotRun({ unsaved: [], expired: ["ui-tests"] }));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("ios-screens-pictures-ui-tests");
  });

  it("takes the screens in full after a reuse run with skipped snapshots and ui-tests failed comparison", () => {
    const failedReuse = reusing(8, "failure", ["Compare with the references"], ["snapshots", "matrix.name"]);
    const plan = planFor(iosSnapshotRun(), [failedReuse]);
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("run 8 compared this commit with another run's pictures and failed");
  });
});

describe("a Screens run's plan with sharded iOS UI-test passes", () => {
  it("reuses a run whether all, some, or no sharded ui-test passes saved pictures", () => {
    expect(planFor(shardedIosRun({ unsaved: [] }))).toMatchObject({ path: "reuse", run: 7, commit: REFERENCES });
    expect(planFor(shardedIosRun())).toMatchObject({ path: "reuse", run: 7, commit: REFERENCES });
    expect(planFor(shardedIosRun({ unsaved: ["ui-tests-1", "ui-tests-2", "ui-tests-3"] }))).toMatchObject({
      path: "reuse",
      run: 7,
      commit: REFERENCES,
    });
  });

  it("takes the screens in full when any sharded ui-test pass failed", () => {
    const plan = planFor(shardedIosRun({ jobs: { "ui-tests-2": "failure" } }));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("run 7's ui-tests-2 ended in failure");
  });

  it("takes the screens in full when any sharded ui-test pictures artifact has expired", () => {
    const plan = planFor(shardedIosRun({ unsaved: [], expired: ["ui-tests-3"] }));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("ios-screens-pictures-ui-tests-3");
  });

  it("takes the screens in full when snapshots pictures are missing or expired in a sharded run", () => {
    const missing = planFor(shardedIosRun({ unsaved: ["snapshots", "ui-tests-2"] }));
    expect(missing.path).toBe("full");
    expect(missing.why).toContain("ios-screens-pictures-snapshots");
    const expired = planFor(shardedIosRun({ expired: ["snapshots"] }));
    expect(expired.path).toBe("full");
    expect(expired.why).toContain("ios-screens-pictures-snapshots");
  });
});
