// usage: node tools/count-ui-test-failures.ts [days]
// How often each UI test failed in both boppin apps' Screens and Devices workflows, per job, over the runs of the
// last <days> days (30 when left out), and how often it failed, then passed when run once more.
// Reads each job's log through gh, which must be signed in, from inside the repo. An iOS log holds xcodebuild's
// output and is a few hundred KB; the artifacts hold the same in result bundles of 50 MB and more. An Android log
// holds a line per test and try (tools/second-try.ts). Android Devices's runs for a release are Android Release's,
// and not counted.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { stderrOf } from "./stderr.ts";
import { countJob, type JobCount, tableLines } from "./ui-test-failures.ts";

const WORKFLOWS = ["ios-screens.yml", "ios-devices.yml", "android-screens.yml", "android-devices.yml"];
// GitHub allows more, but each log is a download of its own.
const AT_ONCE = 6;

const days = Number(process.argv[2] ?? 30);
if (!Number.isFinite(days) || days <= 0) {
  console.error("usage: node tools/count-ui-test-failures.ts [days]");
  process.exit(2);
}
const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// gh fills {owner}/{repo} from the checkout's remote.
async function github(path: string, ...flags: string[]): Promise<string> {
  const { stdout } = await promisify(execFile)("gh", ["api", `repos/{owner}/{repo}/actions/${path}`, ...flags], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  return stdout;
}

async function lines(path: string, jq: string): Promise<string[]> {
  return (await github(path, "--paginate", "--jq", jq)).split("\n").filter((line) => line !== "");
}

async function each<T>(items: T[], work: (item: T) => Promise<void>): Promise<void> {
  const left = [...items];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let item = left.shift(); item !== undefined; item = left.shift()) await work(item);
    }),
  );
}

for (const workflow of WORKFLOWS) {
  // A cancelled or skipped run ended no test. Every attempt's jobs, since each ran the tests.
  const runs = await lines(
    `workflows/${workflow}/runs?per_page=100&created=${encodeURIComponent(`>=${since}`)}`,
    '.workflow_runs[] | select(.conclusion == "success" or .conclusion == "failure") | .id',
  );
  const jobs: { id: string; name: string }[] = [];
  await each(runs, async (run) => {
    // The step has been "UI tests" and "UI tests, light and dark": a job whose tests never started has no log to read.
    const ended = await lines(
      `runs/${run}/jobs?per_page=100&filter=all`,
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
      // The flag: a log carries the colours of the commands it ran, which gh otherwise refuses to print.
      log = await github(`jobs/${id}/logs`, "--allow-escape-sequences");
    } catch (error) {
      // A log GitHub has deleted, after the repo's retention time. Anything else, such as a rate limit,
      // ends the count: a table from the logs that happened to arrive would understate every test. The
      // status is read off gh's error text, the only place gh gives it.
      if (!/HTTP (404|410)/.test(stderrOf(error))) throw error;
      gone += 1;
      return;
    }
    const count = counts.get(name) ?? { jobs: 0, tests: new Map() };
    counts.set(name, count);
    countJob(count, log);
  });

  console.log(
    `${workflow}: ${runs.length} runs since ${since} that ended in success or failure${gone > 0 ? `, ${gone} jobs' logs not read` : ""}`,
  );
  for (const [name, count] of [...counts].sort(([a], [b]) => a.localeCompare(b))) {
    for (const line of tableLines(name, count)) console.log(line);
  }
  console.log("");
}
