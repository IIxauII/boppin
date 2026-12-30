import { type App, type Job, type Lookups, type Run } from "../screens-plan.ts";

export const HEAD = "b".repeat(40);
export const REFERENCES = "a".repeat(40);
const PASSES = ["light", "dark"];

export function run(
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

export function reusing(
  id: number,
  compare: string,
  failedSteps: readonly string[] = compare === "failure" ? ["Compare with the references"] : [],
  skippedPasses: readonly string[] = ["matrix.name"],
): Run {
  return {
    id,
    jobs: [
      { name: "plan", conclusion: "success", failedSteps: [] },
      ...skippedPasses.map((name) => ({ name, conclusion: "skipped", failedSteps: [] })),
      { name: "compare", conclusion: compare, failedSteps },
    ],
    artifacts: [{ name: "ios-screens", expired: false }],
  };
}

export function look(found: {
  readonly changed?: readonly string[];
  readonly onReferences?: readonly Run[];
  readonly onHead?: readonly Run[];
}): Lookups {
  return {
    changed: () => found.changed ?? ["ios/references.txt"],
    runsOn: (commit) => (commit === REFERENCES ? (found.onReferences ?? []) : (found.onHead ?? [])),
  };
}

export function androidLook(onReferences: readonly Run[], onHead: readonly Run[] = []): Lookups {
  return look({ changed: ["android/references.txt"], onReferences, onHead });
}
