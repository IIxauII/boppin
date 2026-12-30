import { describe, expect, it } from "vitest";
import { type App, type Job, type Lookups, planScreens, type Run } from "../screens-plan.ts";

const HEAD = "b".repeat(40);
const REFERENCES = "a".repeat(40);
const PASSES = ["light", "dark"];
const SHARDED_ANDROID_PASSES = ["light-1", "light-2", "dark-1", "dark-2", "wide", "largest-text-1", "largest-text-2"];

function run(
  id: number,
  change: {
    readonly jobs?: Readonly<Record<string, string | null>>;
    readonly expired?: readonly string[];
    readonly unsaved?: readonly string[];
    readonly passes?: readonly string[];
  } = {},
  app: App = "ios",
): Run {
  const passes = change.passes ?? PASSES;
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
      { name: `${app}-screens-pictures-${name}`, expired: change.expired?.includes(name) ?? false },
      { name: `${app}-screens-${name}`, expired: false },
    ]);
  return { id, jobs, artifacts: [...artifacts, { name: `${app}-screens`, expired: false }] };
}

function reusing(
  id: number,
  compare: string,
  failedSteps: readonly string[] = compare === "failure" ? ["Compare with the references"] : [],
): Run {
  return {
    id,
    jobs: [
      { name: "plan", conclusion: "success", failedSteps: [] },
      // GitHub lists the skipped passes as one job.
      { name: "matrix.name", conclusion: "skipped", failedSteps: [] },
      { name: "compare", conclusion: compare, failedSteps },
    ],
    artifacts: [{ name: "ios-screens", expired: false }],
  };
}

function look(found: {
  readonly changed?: readonly string[];
  readonly onReferences?: readonly Run[];
  readonly onHead?: readonly Run[];
}): Lookups {
  return {
    changed: () => found.changed ?? ["ios/references.txt"],
    runsOn: (commit) => (commit === REFERENCES ? (found.onReferences ?? []) : (found.onHead ?? [])),
  };
}

describe("a Screens run's plan to reuse pictures", () => {
  it("reuses the pictures of the references' commit when only ios/references.txt differs from it", () => {
    const plan = planScreens("ios", HEAD, REFERENCES, look({ onReferences: [run(7)] }));
    expect(plan).toMatchObject({ path: "reuse", run: 7, commit: REFERENCES });
    expect(plan.why).toContain("only in ios/references.txt");
  });

  it("reuses the newest run whose passes all succeeded and whose pictures are still there", () => {
    const runs = [run(9, { jobs: { dark: "failure" } }), run(8, { expired: ["light"] }), run(7), run(6)];
    expect(planScreens("ios", HEAD, REFERENCES, look({ onReferences: runs }))).toMatchObject({ path: "reuse", run: 7 });
  });

  it("reuses a run whatever its comparison ended in", () => {
    const passed = run(7, { jobs: { compare: "success" } });
    expect(planScreens("ios", HEAD, REFERENCES, look({ onReferences: [passed] }))).toMatchObject({
      path: "reuse",
      run: 7,
    });
  });

  it("reuses a run whose merged plan job failed when every pass still succeeded", () => {
    const fallback = run(7, { jobs: { plan: "failure" } });
    expect(planScreens("ios", HEAD, REFERENCES, look({ onReferences: [fallback] }))).toMatchObject({
      path: "reuse",
      run: 7,
    });
  });

  it("still reuses an earlier run that had separate affected and plan jobs", () => {
    const base = run(7);
    const earlier: Run = {
      ...base,
      jobs: [{ name: "affected", conclusion: "success", failedSteps: [] }, ...base.jobs],
    };
    expect(planScreens("ios", HEAD, REFERENCES, look({ onReferences: [earlier] }))).toMatchObject({
      path: "reuse",
      run: 7,
    });
  });
});

describe("a Screens run's plan, between the two boppin apps", () => {
  it("reuses the Android boppin app's pictures when only android/references.txt differs", () => {
    const plan = planScreens(
      "android",
      HEAD,
      REFERENCES,
      look({ changed: ["android/references.txt"], onReferences: [run(7, {}, "android")] }),
    );
    expect(plan).toMatchObject({ path: "reuse", run: 7, commit: REFERENCES });
    expect(plan.why).toContain("only in android/references.txt");
  });

  it("reuses no other app's pictures", () => {
    const plan = planScreens(
      "android",
      HEAD,
      REFERENCES,
      look({ changed: ["android/references.txt"], onReferences: [run(7)] }),
    );
    expect(plan).toMatchObject({ path: "full" });
    expect(plan.why).toContain("android-screens-pictures-light");
  });
});

const androidRun = (change: Parameters<typeof run>[1] = {}) =>
  run(7, { ...change, passes: SHARDED_ANDROID_PASSES }, "android");
const androidLook = (onReferences: readonly Run[]) => look({ changed: ["android/references.txt"], onReferences });

describe("a Screens run's plan with sharded passes", () => {
  it("reuses a run when every sharded pass succeeded and saved its pictures", () => {
    const plan = planScreens("android", HEAD, REFERENCES, androidLook([androidRun()]));
    expect(plan).toMatchObject({ path: "reuse", run: 7, commit: REFERENCES });
  });

  it("takes the screens in full when any shard's pictures artifact was never saved", () => {
    const plan = planScreens("android", HEAD, REFERENCES, androidLook([androidRun({ unsaved: ["light-2"] })]));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("android-screens-pictures-light-2");
  });

  it("takes the screens in full when any shard's pictures artifact has expired", () => {
    const plan = planScreens("android", HEAD, REFERENCES, androidLook([androidRun({ expired: ["largest-text-2"] })]));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("android-screens-pictures-largest-text-2");
  });

  it("takes the screens in full when any shard job failed", () => {
    const plan = planScreens("android", HEAD, REFERENCES, androidLook([androidRun({ jobs: { "dark-2": "failure" } })]));
    expect(plan.path).toBe("full");
    expect(plan.why).toContain("run 7's dark-2 ended in failure");
  });
});

describe("a Screens run's plan after a run that reused pictures", () => {
  it("reuses again after a run that reused and passed", () => {
    const found = look({ onReferences: [run(7)], onHead: [reusing(8, "success")] });
    expect(planScreens("ios", HEAD, REFERENCES, found)).toMatchObject({ path: "reuse", run: 7 });
  });

  it("reuses again after a run that reused and failed before it compared anything, as when the references weren't recorded yet", () => {
    const found = look({
      onReferences: [run(7)],
      onHead: [reusing(8, "failure", ["Fetch the references ios/references.txt names"])],
    });
    expect(planScreens("ios", HEAD, REFERENCES, found)).toMatchObject({ path: "reuse", run: 7 });
  });
});

const IN_FULL: [when: string, references: string, found: Lookups, why: string][] = [
  ["ios/references.txt names none", "", look({ onReferences: [run(7)] }), "names no references yet"],
  [
    "ios/references.txt names no full sha",
    "--upload-pack=x",
    look({ onReferences: [run(7)] }),
    "no commit by its full sha",
  ],
  [
    "another file differs too",
    REFERENCES,
    look({ changed: ["ios/references.txt", "ios/App/BopPage.swift"], onReferences: [run(7)] }),
    "ios/App/BopPage.swift",
  ],
  ["no run took pictures of the references' commit", REFERENCES, look({}), "no Screens run took pictures"],
  [
    "a pass failed",
    REFERENCES,
    look({ onReferences: [run(7, { jobs: { dark: "failure" } })] }),
    "run 7's dark ended in failure",
  ],
  [
    "a pass still runs",
    REFERENCES,
    look({ onReferences: [run(7, { jobs: { light: null } })] }),
    "run 7's light hasn't ended",
  ],
  [
    "the pictures have expired",
    REFERENCES,
    look({ onReferences: [run(7, { expired: ["dark"] })] }),
    "ios-screens-pictures-dark",
  ],
  [
    "the run found the app unaffected and skipped its passes",
    REFERENCES,
    look({
      onReferences: [
        run(7, { jobs: { light: "skipped", dark: "skipped", compare: "skipped" }, unsaved: ["light", "dark"] }),
      ],
    }),
    "run 7's light ended in skipped",
  ],
  [
    "a pass saved no pictures",
    REFERENCES,
    look({ onReferences: [run(7, { unsaved: ["light"] })] }),
    "ios-screens-pictures-light",
  ],
  [
    "the only run took its screens in one job with its comparison",
    REFERENCES,
    look({
      onReferences: [
        {
          id: 7,
          jobs: [{ name: "screens", conclusion: "failure", failedSteps: [] }],
          artifacts: [{ name: "ios-screens", expired: false }],
        },
      ],
    }),
    "run 7's screens ended in failure",
  ],
  [
    "the only run reused pictures itself",
    REFERENCES,
    look({ onReferences: [reusing(7, "success")] }),
    "run 7's matrix.name ended in skipped",
  ],
  [
    "an earlier run on this commit reused pictures and failed",
    REFERENCES,
    look({ onReferences: [run(7)], onHead: [reusing(8, "failure")] }),
    "run 8 compared this commit with another run's pictures and failed",
  ],
];

describe("a Screens run's plan to take the screens in full", () => {
  it.each(IN_FULL)("takes the screens in full when %s, and says so", (_, references, found, why) => {
    const plan = planScreens("ios", HEAD, references, found);
    expect(plan.path).toBe("full");
    expect(plan.why).toContain(why);
  });

  it("names the first files that differ, and counts the others", () => {
    const changed = ["a.swift", "b.swift", "c.swift", "d.swift", "ios/references.txt", "e.swift"];
    expect(planScreens("ios", HEAD, REFERENCES, look({ changed })).why).toContain(
      "a.swift, b.swift, c.swift and 2 more",
    );
  });

  it("asks GitHub nothing when another file differs", () => {
    const found: Lookups = {
      changed: () => ["README.md"],
      runsOn: () => {
        throw new Error("asked");
      },
    };
    expect(planScreens("ios", HEAD, REFERENCES, found).why).toContain("README.md");
  });
});

describe("a Screens run's plan with git or GitHub out of reach", () => {
  it("takes the screens in full, never fails, when git or GitHub can't be asked", () => {
    const unreachable: Lookups = {
      changed: () => {
        throw new Error(
          "Command failed: git fetch --no-tags --depth 1 origin aaaa\nfatal: remote error: upload-pack: not our ref",
        );
      },
      runsOn: () => [],
    };
    expect(planScreens("ios", HEAD, REFERENCES, unreachable)).toEqual({
      path: "full",
      why: "looking for pictures to reuse failed: Command failed: git fetch --no-tags --depth 1 origin aaaa",
    });
    const noAnswer: Lookups = {
      changed: () => ["ios/references.txt"],
      runsOn: () => {
        throw new Error("gh: Not Found (HTTP 404)");
      },
    };
    expect(planScreens("ios", HEAD, REFERENCES, noAnswer).path).toBe("full");
  });
});
