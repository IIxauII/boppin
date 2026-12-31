export interface Job {
  readonly name: string;
  readonly conclusion: string | null;
  readonly failedSteps: readonly string[];
}

export interface Artifact {
  readonly name: string;
  readonly expired: boolean;
}

export interface Run {
  readonly id: number;
  readonly jobs: readonly Job[];
  readonly artifacts: readonly Artifact[];
}

export interface Lookups {
  readonly changed: (from: string, to: string) => readonly string[];
  readonly runsOn: (commit: string) => readonly Run[];
}

export type App = "ios" | "android";

export type Plan = { path: "reuse"; run: number; commit: string; why: string } | { path: "full"; why: string };

// Any other job of the Screens workflows counts as a pass, which must have pictures; `affected` stays for older runs.
const NOT_A_PASS = ["affected", "plan", "compare"];
// In a run with a `snapshots` pass, UI-test passes only upload pictures when they take `looked-at` shots.
const PICTURES_OPTIONAL = /^(?:emulator-|ui-tests(?:-|$))/u;
// The step's name in both Screens workflows.
const COMPARISON_STEP = "Compare with the references";

export function planScreens(app: App, head: string, references: string, look: Lookups): Plan {
  const referencesFile = `${app}/references.txt`;
  if (references === "") return full(`${referencesFile} names no references yet`);
  // The PR writes this line, and git would take one such as `--upload-pack=x` for an option.
  if (!/^[0-9a-f]{40}$/u.test(references)) return full(`${referencesFile} names no commit by its full sha`);
  try {
    const others = look.changed(references, head).filter((file) => file !== referencesFile);
    if (others.length > 0) {
      return full(
        `this commit differs from ${references}, the references' commit, in more than ${referencesFile}: ${listed(others)}`,
      );
    }
    // Two runs' pictures of one commit can differ, and reusing the same ones again would fail every later run.
    const differed = look.runsOn(head).find((run) => comparedAnotherRunsAndFailed(run));
    if (differed !== undefined) {
      return full(
        `run ${differed.id} compared this commit with another run's pictures and failed, so this one takes its own`,
      );
    }
    const whyNot: string[] = [];
    for (const run of look.runsOn(references)) {
      const why = whyNotReused(run, app);
      if (why === undefined) {
        return {
          path: "reuse",
          run: run.id,
          commit: references,
          why: `this commit differs from ${references}, the references' commit, only in ${referencesFile}, so its screens are the ones run ${run.id} took of that commit`,
        };
      }
      whyNot.push(why);
    }
    if (whyNot.length === 0) return full(`no Screens run took pictures of ${references}, the references' commit`);
    return full(`no Screens run of ${references}, the references' commit, has pictures to reuse: ${whyNot.join("; ")}`);
  } catch (error) {
    return full(`looking for pictures to reuse failed: ${firstLine(error)}`);
  }
}

function full(why: string): Plan {
  return { path: "full", why };
}

function whyNotReused(run: Run, app: App): string | undefined {
  const picturesOf = (pass: string) => `${app}-screens-pictures-${pass}`;
  const passes = run.jobs.filter((job) => !NOT_A_PASS.includes(job.name));
  if (passes.length === 0) return `run ${run.id} has no pass`;
  const failed = passes.find((job) => job.conclusion !== "success");
  if (failed !== undefined)
    return `run ${run.id}'s ${failed.name} ${failed.conclusion === null ? "hasn't ended" : `ended in ${failed.conclusion}`}`;
  const hasSnapshots = passes.some((job) => job.name === "snapshots");
  const missing = passes.find((job) => {
    const artifact = run.artifacts.find((each) => each.name === picturesOf(job.name));
    if (artifact !== undefined) return artifact.expired;
    return !(hasSnapshots && PICTURES_OPTIONAL.test(job.name));
  });
  if (missing !== undefined) return `run ${run.id}'s ${picturesOf(missing.name)} has expired or was never saved`;
  return undefined;
}

/** The compare job also fails before it compares, as on references not yet recorded, so its failed step counts. */
function comparedAnotherRunsAndFailed(run: Run): boolean {
  const passes = run.jobs.filter((job) => !NOT_A_PASS.includes(job.name));
  const compare = run.jobs.find((job) => job.name === "compare");
  return (
    compare?.conclusion === "failure" &&
    compare.failedSteps.includes(COMPARISON_STEP) &&
    passes.every((job) => job.conclusion === "skipped")
  );
}

function listed(files: readonly string[]): string {
  const shown = files.slice(0, 3).join(", ");
  return files.length > 3 ? `${shown} and ${files.length - 3} more` : shown;
}

function firstLine(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).split("\n")[0] ?? "";
}
