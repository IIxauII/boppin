import { cp, mkdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { run } from "../run.ts";
import { type Answer, answersIn } from "./answer.ts";

const ASKING = "worker/test/compare-pages";

/** What `main` was when this branch last met it, so nothing merged since shows as the branch's own difference. */
export async function metMain(repo: string, main: string): Promise<string> {
  return (await run("git", ["merge-base", main, "HEAD"], { cwd: repo })).stdout.trim();
}

/** A copy with its own packages, as the two versions may build on different ones. */
export async function copyOf(commit: string, repo: string, to: string): Promise<void> {
  await mkdir(to, { recursive: true });
  const archive = `${to}.tar`;
  await run("git", ["archive", "--output", archive, commit], { cwd: repo });
  await run("tar", ["-x", "-f", archive, "-C", to]);
  await run("pnpm", ["install", "--frozen-lockfile", "--prefer-offline"], { cwd: to });
  // Both answer this tree's requests, each with its own `answers.ts`, which builds on its own tests' helpers.
  if (existsSync(join(to, ASKING))) await cp(join(repo, ASKING, "requests.ts"), join(to, ASKING, "requests.ts"));
  else await cp(join(repo, ASKING), join(to, ASKING), { recursive: true });
}

export async function answersOf(tree: string, report: string): Promise<Map<string, Answer>> {
  const config = "test/compare-pages/vitest.config.ts";
  const asking = run(
    "pnpm",
    ["exec", "vitest", "run", "--config", config, "--reporter=json", `--outputFile=${report}`],
    { cwd: join(tree, "worker"), maxBuffer: 64 * 1024 * 1024 },
  );
  try {
    await asking;
  } catch (error) {
    // A request with no answer fails the run too, and the report names it.
    if (!existsSync(report)) throw error;
  }
  return answersIn(JSON.parse(await readFile(report, "utf8")));
}
