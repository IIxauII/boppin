import { run } from "./run.ts";
import { stderrOf } from "./stderr.ts";
import { countJob, type JobCount, NO_JOBS, tableLines } from "./ui-test-failures.ts";

// GitHub lists Android Devices's runs for a release under Android Release, so they aren't counted.
const WORKFLOWS = ["ios-screens.yml", "ios-devices.yml", "android-screens.yml", "android-devices.yml"];
const AT_ONCE = 6;

const days = Number(process.argv[2] ?? 30);
if (!Number.isFinite(days) || days <= 0) {
  console.error("usage: node tools/count-ui-test-failures.ts [days]");
  process.exit(2);
}
const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// gh itself fills {owner}/{repo}, from the checkout's remote.
async function github(path: string, ...flags: readonly string[]): Promise<string> {
  const { stdout } = await run("gh", ["api", `repos/{owner}/{repo}/actions/${path}`, ...flags], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  return stdout;
}

async function lines(path: string, jq: string): Promise<string[]> {
  return (await github(path, "--paginate", "--jq", jq)).split("\n").filter((line) => line !== "");
}

async function each<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  const left = [...items];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let item = left.shift(); item !== undefined; item = left.shift()) await work(item);
    }),
  );
}

for (const workflow of WORKFLOWS) {
  const runs = await lines(
    `workflows/${workflow}/runs?per_page=100&created=${encodeURIComponent(`>=${since}`)}`,
    '.workflow_runs[] | select(.conclusion == "success" or .conclusion == "failure") | .id',
  );
  const jobs: { readonly id: string; readonly name: string }[] = [];
  await each(runs, async (runId) => {
    // `filter=all` gives every attempt's jobs, and older runs name the step "UI tests, light and dark".
    const ended = await lines(
      `runs/${runId}/jobs?per_page=100&filter=all`,
      '.jobs[] | select(any(.steps[]?; (.name | startswith("UI tests")) and (.conclusion == "success" or .conclusion == "failure"))) | [.id, .name] | @tsv',
    );
    for (const line of ended) {
      const [id = "", name = ""] = line.split("\t");
      jobs.push({ id, name });
    }
  });

  const counts = new Map<string, JobCount>();
  let gone = 0;
  await each(jobs, async ({ id, name }) => {
    let log: string;
    try {
      // The artifacts hold the same in result bundles of 50 MB and more. Without the flag, gh refuses to print a log's
      // colours.
      log = await github(`jobs/${id}/logs`, "--allow-escape-sequences");
    } catch (error) {
      // GitHub deletes a log after the repo's retention time. Any other error, such as a rate limit, ends the count: a
      // table from only some logs would understate every test. gh gives the status only in its error text.
      if (!/HTTP (404|410)/u.test(stderrOf(error))) throw error;
      gone += 1;
      return;
    }
    counts.set(name, countJob(counts.get(name) ?? NO_JOBS, log));
  });

  console.log(
    `${workflow}: ${runs.length} runs since ${since} that ended in success or failure${gone > 0 ? `, ${gone} jobs' logs not read` : ""}`,
  );
  for (const [name, count] of [...counts].toSorted(
    ([a]: readonly [string, JobCount], [b]: readonly [string, JobCount]) => a.localeCompare(b),
  )) {
    for (const line of tableLines(name, count)) console.log(line);
  }
  console.log("");
}
