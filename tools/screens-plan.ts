// Whether a boppin app's Screens run takes its own pictures or compares another run's: the heads of
// .github/workflows/ios-screens.yml and android-screens.yml.

/** A job and an artifact of a Screens run, as GitHub's API names them. */
export interface Job {
  readonly name: string;
  /** `null` while the job runs. */
  readonly conclusion: string | null;
  /** Not a field of GitHub's: tools/plan-screens.ts gathers it from the job's steps. */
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

/** What the plan asks of git and GitHub. Either may throw: the plan is then a full run. */
export interface Lookups {
  /** The files that differ between two commits. */
  readonly changed: (from: string, to: string) => readonly string[];
  /** The Screens runs on a commit that weren't skipped, newest first. */
  readonly runsOn: (commit: string) => readonly Run[];
}

/** A boppin app, as its folder, its Screens workflow and its pictures are named. */
export type App = "ios" | "android";

export type Plan =
  /** `run` took the pictures, of `commit`. */
  { path: "reuse"; run: number; commit: string; why: string } | { path: "full"; why: string };

// The workflows' jobs that take no pictures: every other job of a run is one of its passes.
const NOT_A_PASS = ["affected", "plan", "compare"];
// The compare job's step that fails on a screen that differs, as both Screens workflows name it.
const COMPARISON_STEP = "Compare with the references";

/**
 * `head` is the PR branch's commit and `references` the line of its `<app>/references.txt`, the commit the
 * references were recorded from. When the two differ in that file alone, head's screens are that commit's,
 * so the pictures a run took of it are compared in place of the simulators or emulators taking them again. Anything
 * short of that is a full run, never a failure.
 */
export function planScreens(app: App, head: string, references: string, look: Lookups): Plan {
  const referencesFile = `${app}/references.txt`;
  if (references === "") return full(`${referencesFile} names no references yet`);
  // Before it reaches git or GitHub: the line is the PR's to write.
  if (!/^[0-9a-f]{40}$/u.test(references)) return full(`${referencesFile} names no commit by its full sha`);
  try {
    const others = look.changed(references, head).filter((file) => file !== referencesFile);
    if (others.length > 0) {
      return full(
        `this commit differs from ${references}, the references' commit, in more than ${referencesFile}: ${listed(others)}`,
      );
    }
    // The way out when a run's pictures differ from the references recorded from another run of that commit.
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

/** A run whose tests failed, or on iOS its accessibility audits, proves nothing of its pictures, and an expired artifact has none. */
function whyNotReused(run: Run, app: App): string | undefined {
  const picturesOf = (pass: string) => `${app}-screens-pictures-${pass}`;
  const passes = run.jobs.filter((job) => !NOT_A_PASS.includes(job.name));
  if (passes.length === 0) return `run ${run.id} has no pass`;
  const failed = passes.find((job) => job.conclusion !== "success");
  if (failed !== undefined)
    return `run ${run.id}'s ${failed.name} ${failed.conclusion === null ? "hasn't ended" : `ended in ${failed.conclusion}`}`;
  const missing = passes.find(
    (job) => !run.artifacts.some((artifact) => artifact.name === picturesOf(job.name) && !artifact.expired),
  );
  if (missing !== undefined) return `run ${run.id}'s ${picturesOf(missing.name)} has expired or was never saved`;
  return undefined;
}

/** Only a comparison that was made and differed: a compare job that failed before it, as on references not yet recorded, says nothing of the pictures. */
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
