import { describe, expect, it } from "vitest";
import { planScreens } from "../screens-plan.ts";
import { HEAD, look, REFERENCES, reusing, run } from "./screens-plan-fixtures.ts";

const IOS_SNAPSHOT_PASSES = ["snapshots", "ui-tests"];
const SHARDED_IOS_SNAPSHOT_PASSES = ["snapshots", "ui-tests-1", "ui-tests-2"];

const iosSnapshotRun = (change: Parameters<typeof run>[1] = {}) =>
  run(7, { passes: IOS_SNAPSHOT_PASSES, unsaved: ["ui-tests"], ...change });

describe("a Screens run's plan with a hosted snapshots pass and UI-test passes", () => {
  it("reuses a run when snapshots saved its pictures and ui-tests saved none", () => {
    const plan = planScreens("ios", HEAD, REFERENCES, look({ onReferences: [iosSnapshotRun()] }));
    expect(plan).toMatchObject({ path: "reuse", run: 7, commit: REFERENCES });
  });

  it("reuses a run when snapshots saved its pictures and sharded ui-tests saved none", () => {
    const snapshotRun = iosSnapshotRun({ passes: SHARDED_IOS_SNAPSHOT_PASSES, unsaved: ["ui-tests-2"] });
    const plan = planScreens("ios", HEAD, REFERENCES, look({ onReferences: [snapshotRun] }));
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
