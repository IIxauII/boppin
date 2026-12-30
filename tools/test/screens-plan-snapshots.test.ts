import { describe, expect, it } from "vitest";
import { type Job, type Lookups, planScreens, type Run } from "../screens-plan.ts";

const HEAD = "b".repeat(40);
const REFERENCES = "a".repeat(40);
const PASSES = ["snapshots", "emulator-1", "emulator-2", "emulator-3"];

function snapshotRun(
  change: {
    readonly jobs?: Readonly<Record<string, string | null>>;
    readonly expired?: readonly string[];
    readonly unsaved?: readonly string[];
  } = {},
): Run {
  const unsaved = change.unsaved ?? ["emulator-2", "emulator-3"];
  const job = (name: string, usual: string, failedSteps: readonly string[] = []): Job => {
    const changed = change.jobs?.[name];
    return { name, conclusion: changed === undefined ? usual : changed, failedSteps };
  };
  const jobs = [
    job("plan", "success"),
    ...PASSES.map((name) => job(name, "success")),
    job("compare", "failure", ["Compare with the references"]),
  ];
  const artifacts = PASSES.filter((name) => !unsaved.includes(name)).flatMap((name) => [
    { name: `android-screens-pictures-${name}`, expired: change.expired?.includes(name) ?? false },
    { name: `android-screens-${name}`, expired: false },
  ]);
  return { id: 7, jobs, artifacts: [...artifacts, { name: "android-screens", expired: false }] };
}

function androidLook(onReferences: readonly Run[], onHead: readonly Run[] = []): Lookups {
  return {
    changed: () => ["android/references.txt"],
    runsOn: (commit) => (commit === REFERENCES ? onReferences : onHead),
  };
}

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
    const failedReuse: Run = {
      id: 8,
      jobs: [
        { name: "plan", conclusion: "success", failedSteps: [] },
        { name: "snapshots", conclusion: "skipped", failedSteps: [] },
        { name: "matrix.name", conclusion: "skipped", failedSteps: [] },
        { name: "compare", conclusion: "failure", failedSteps: ["Compare with the references"] },
      ],
      artifacts: [{ name: "android-screens", expired: false }],
    };
    const plan = planScreens("android", HEAD, REFERENCES, androidLook([snapshotRun()], [failedReuse]));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("run 8 compared this commit with another run's pictures and failed");
  });
});
