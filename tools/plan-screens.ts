// usage: node tools/plan-screens.ts <head sha> <app>
// Run by a boppin app's Screens workflow's plan job (<app>-screens.yml), in a checkout of the PR branch's commit, with gh signed in by
// GH_TOKEN: says whether the run takes its own pictures, and writes the plan to the job's outputs.
// With its arguments it always exits 0: a plan that can't be made is a full run.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { field } from "./json.ts";
import { type App, type Artifact, type Job, type Lookups, planScreens, type Run } from "./screens-plan.ts";
import { stderrOf } from "./stderr.ts";

const DEVICE: Record<App, string> = { ios: "simulator", android: "emulator" };

const isApp = (name: string): name is App => Object.hasOwn(DEVICE, name);

const [head, app] = process.argv.slice(2);
if (head === undefined || app === undefined || !isApp(app)) {
  console.error(`usage: node tools/plan-screens.ts <head sha> ${Object.keys(DEVICE).join("|")}`);
  process.exit(2);
}
const workflow = `${app}-screens.yml`;
const device = DEVICE[app];

function said(command: string, args: readonly string[]): string {
  try {
    return execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    // What git or gh said last, for the run's summary, in place of Node's message, which is the whole command.
    const last = stderrOf(error).trim().split("\n").at(-1) ?? "";
    throw new Error(last === "" ? (error instanceof Error ? error.message : String(error)) : last, { cause: error });
  }
}

// gh fills {owner}/{repo} from GH_REPO or the checkout's remote.
function github(path: string, jq: string): unknown {
  return JSON.parse(said("gh", ["api", `repos/{owner}/{repo}/actions/${path}`, "--jq", jq]));
}

const isName = (value: unknown): value is string => typeof value === "string";
const isJob = (value: unknown): value is Job => {
  const conclusion = field(value, "conclusion");
  const failedSteps = field(value, "failedSteps");
  return (
    isName(field(value, "name")) &&
    (conclusion === null || isName(conclusion)) &&
    Array.isArray(failedSteps) &&
    failedSteps.every((step) => isName(step))
  );
};
const isArtifact = (value: unknown): value is Artifact =>
  isName(field(value, "name")) && typeof field(value, "expired") === "boolean";

/** A list of GitHub's as `jq` shapes it, each entry checked: one of another shape throws, and the plan is a full run. */
function listed<T>(path: string, jq: string, fits: (entry: unknown) => entry is T): T[] {
  const answer = github(path, jq);
  if (!Array.isArray(answer) || !answer.every((one) => fits(one)))
    throw new Error(`GitHub's answer to ${path} has another shape`);
  return answer;
}

const look: Lookups = {
  changed(from, to) {
    // The checkout holds the PR branch's commit alone. GitHub serves any commit of the repo by its sha, also
    // one no branch holds any more.
    said("git", ["fetch", "--no-tags", "--depth", "1", "origin", from]);
    return said("git", ["diff", "--name-only", from, to])
      .split("\n")
      .filter((file) => file !== "");
  },
  runsOn(commit) {
    // Any other label on the PR starts a run that skips every job: it has nothing to read.
    const ids = listed(
      `workflows/${workflow}/runs?head_sha=${commit}&per_page=100`,
      '[.workflow_runs | sort_by(.created_at) | reverse | .[] | select(.conclusion != "skipped") | .id]',
      (id): id is number => typeof id === "number",
    );
    return ids.map((id): Run => ({
      id,
      jobs: listed(
        `runs/${id}/jobs?per_page=100`,
        '[.jobs[] | {name, conclusion, failedSteps: [.steps[]? | select(.conclusion == "failure") | .name]}]',
        isJob,
      ),
      artifacts: listed(`runs/${id}/artifacts?per_page=100`, "[.artifacts[] | {name, expired}]", isArtifact),
    }));
  },
};

// The line as the commit holds it, whatever the checkout's files say.
function referencesLine(commit: string): string {
  try {
    return (said("git", ["show", `${commit}:${app}/references.txt`]).split("\n")[0] ?? "").trim();
  } catch {
    return "";
  }
}

const plan = planScreens(app, head, referencesLine(head), look);
const runs = `${process.env.GITHUB_SERVER_URL ?? "https://github.com"}/${process.env.GITHUB_REPOSITORY ?? ""}/actions/runs`;
console.log(
  plan.path === "reuse"
    ? `Comparing the pictures of [run ${plan.run}](${runs}/${plan.run}), with no ${device}: ${plan.why}.`
    : `Taking the screens on the ${device}s: ${plan.why}.`,
);
if (process.env.GITHUB_OUTPUT !== undefined) {
  const outputs = plan.path === "reuse" ? { path: plan.path, run: plan.run, commit: plan.commit } : { path: plan.path };
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    Object.entries(outputs)
      .map(([name, value]: readonly [string, string | number]) => `${name}=${value}\n`)
      .join(""),
  );
}
