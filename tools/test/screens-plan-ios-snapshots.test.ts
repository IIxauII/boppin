import { describe, expect, it } from "vitest";
import { planScreens } from "../screens-plan.ts";
import { HEAD, look, REFERENCES, reusing, run } from "./screens-plan-fixtures.ts";

const IOS_SNAPSHOT_PASSES = ["snapshots", "ui-tests"];
const SHARDED_IOS_SNAPSHOT_PASSES = ["snapshots", "ui-tests-1", "ui-tests-2", "ui-tests-3"];

const iosSnapshotRun = (change: Parameters<typeof run>[1] = {}) =>
  run(7, { passes: IOS_SNAPSHOT_PASSES, unsaved: ["ui-tests"], ...change });

const shardedIosRun = (change: Parameters<typeof run>[1] = {}) =>
  run(7, { passes: SHARDED_IOS_SNAPSHOT_PASSES, unsaved: ["ui-tests-2"], ...change });

describe("a Screens run's plan with a hosted snapshots pass and UI-test passes", () => {
  it("reuses a run when snapshots saved its pictures and ui-tests saved none", () => {
    const plan = planScreens("ios", HEAD, REFERENCES, look({ onReferences: [iosSnapshotRun()] }));
    expect(plan).toMatchObject({ path: "reuse", run: 7, commit: REFERENCES });
  });

  it("takes the screens in full when the snapshots pictures artifact was never saved", () => {
    const snapshotRun = iosSnapshotRun({ unsaved: ["snapshots", "ui-tests"] });
    const plan = planScreens("ios", HEAD, REFERENCES, look({ onReferences: [snapshotRun] }));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("ios-screens-pictures-snapshots");
  });

  it("takes the screens in full when ui-tests failed", () => {
    const snapshotRun = iosSnapshotRun({ jobs: { "ui-tests": "failure" } });
    const plan = planScreens("ios", HEAD, REFERENCES, look({ onReferences: [snapshotRun] }));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("run 7's ui-tests ended in failure");
  });

  it("takes the screens in full when a saved ui-tests pictures artifact has expired", () => {
    const snapshotRun = iosSnapshotRun({ unsaved: [], expired: ["ui-tests"] });
    const plan = planScreens("ios", HEAD, REFERENCES, look({ onReferences: [snapshotRun] }));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("ios-screens-pictures-ui-tests");
  });

  it("takes the screens in full after a reuse run with skipped snapshots and ui-tests failed comparison", () => {
    const failedReuse = reusing(8, "failure", ["Compare with the references"], ["snapshots", "matrix.name"]);
    const plan = planScreens(
      "ios",
      HEAD,
      REFERENCES,
      look({ onReferences: [iosSnapshotRun()], onHead: [failedReuse] }),
    );
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("run 8 compared this commit with another run's pictures and failed");
  });
});

describe("a Screens run's plan with sharded iOS UI-test passes", () => {
  it("reuses a run when snapshots and all sharded ui-test passes saved pictures or saved none", () => {
    const allSaved = shardedIosRun({ unsaved: [] });
    expect(planScreens("ios", HEAD, REFERENCES, look({ onReferences: [allSaved] }))).toMatchObject({
      path: "reuse",
      run: 7,
      commit: REFERENCES,
    });
    const noneSaved = shardedIosRun({ unsaved: ["ui-tests-1", "ui-tests-2", "ui-tests-3"] });
    expect(planScreens("ios", HEAD, REFERENCES, look({ onReferences: [noneSaved] }))).toMatchObject({
      path: "reuse",
      run: 7,
      commit: REFERENCES,
    });
  });

  it("takes the screens in full when any sharded ui-test pass failed", () => {
    const failedShard = shardedIosRun({ jobs: { "ui-tests-2": "failure" } });
    const plan = planScreens("ios", HEAD, REFERENCES, look({ onReferences: [failedShard] }));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("run 7's ui-tests-2 ended in failure");
  });

  it("takes the screens in full when any sharded ui-test pictures artifact has expired", () => {
    const expiredShard = shardedIosRun({ unsaved: [], expired: ["ui-tests-3"] });
    const plan = planScreens("ios", HEAD, REFERENCES, look({ onReferences: [expiredShard] }));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("ios-screens-pictures-ui-tests-3");
  });

  it("takes the screens in full when snapshots pictures are missing or expired in a sharded run", () => {
    const missingSnapshots = shardedIosRun({ unsaved: ["snapshots", "ui-tests-2"] });
    expect(planScreens("ios", HEAD, REFERENCES, look({ onReferences: [missingSnapshots] })).why).toContain(
      "ios-screens-pictures-snapshots",
    );
    const expiredSnapshots = shardedIosRun({ expired: ["snapshots"] });
    expect(planScreens("ios", HEAD, REFERENCES, look({ onReferences: [expiredSnapshots] })).why).toContain(
      "ios-screens-pictures-snapshots",
    );
  });
});
