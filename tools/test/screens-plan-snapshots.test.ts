import { describe, expect, it } from "vitest";
import { planScreens } from "../screens-plan.ts";
import { androidLook, HEAD, REFERENCES, reusing, run } from "./screens-plan-fixtures.ts";

const PASSES = ["snapshots", "emulator-1", "emulator-2", "emulator-3"];
const snapshotRun = (change: Parameters<typeof run>[1] = {}) =>
  run(7, { unsaved: ["emulator-2", "emulator-3"], ...change, passes: PASSES }, "android");

describe("a Screens run's plan with a JVM snapshots pass and emulator shards", () => {
  it("reuses a run when snapshots saved its pictures and emulator shards without pictures succeeded", () => {
    const plan = planScreens("android", HEAD, REFERENCES, androidLook([snapshotRun()]));
    expect(plan).toMatchObject({ path: "reuse", run: 7, commit: REFERENCES });
  });

  it("takes the screens in full when the snapshots pictures artifact is missing", () => {
    const plan = planScreens(
      "android",
      HEAD,
      REFERENCES,
      androidLook([snapshotRun({ unsaved: ["snapshots", "emulator-2", "emulator-3"] })]),
    );
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("android-screens-pictures-snapshots");
  });

  it("takes the screens in full when any emulator shard failed", () => {
    const plan = planScreens(
      "android",
      HEAD,
      REFERENCES,
      androidLook([snapshotRun({ jobs: { "emulator-2": "failure" } })]),
    );
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("run 7's emulator-2 ended in failure");
  });

  it("takes the screens in full when an emulator shard's saved pictures artifact has expired", () => {
    const plan = planScreens("android", HEAD, REFERENCES, androidLook([snapshotRun({ expired: ["emulator-1"] })]));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("android-screens-pictures-emulator-1");
  });

  it("takes the screens in full after a reuse run with skipped snapshots and emulator passes failed comparison", () => {
    const failedReuse = reusing(8, "failure", ["Compare with the references"], ["snapshots", "matrix.name"]);
    const plan = planScreens("android", HEAD, REFERENCES, androidLook([snapshotRun()], [failedReuse]));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("run 8 compared this commit with another run's pictures and failed");
  });
});
