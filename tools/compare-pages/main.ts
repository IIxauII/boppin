// For the move to Hono 5 alone (#505): its last ticket removes this folder, `worker/test/compare-pages/` and the task.
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Answer, isPage } from "./answer.ts";
import { answerDifferences, reportLines } from "./differences.ts";
import { type Pair, pageDifferences } from "./draw.ts";
import { answersOf, copyOf, metMain } from "./versions.ts";

const [main = "origin/main"] = process.argv.slice(2);

const repo = fileURLToPath(new URL("../../", import.meta.url));
const out = join(repo, ".compare-pages");
const mainTree = join(out, "main");
const pictures = join(out, "pictures");
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const commit = await metMain(repo, main);
console.log(`Comparing this tree with ${commit}, where it last met ${main}.`);
await copyOf(commit, repo, mainTree);
const [before, after] = await Promise.all([
  answersOf(mainTree, join(out, "main.json")),
  answersOf(repo, join(out, "here.json")),
]);

const differences = new Map<string, string[]>();
const pages: Pair[] = [];
for (const [name, here] of after) {
  const then: Answer | undefined = before.get(name);
  if (then === undefined) throw new Error(`${main} wasn't asked for ${name}`);
  differences.set(name, answerDifferences(then, here));
  if (isPage(then) && isPage(here))
    pages.push({ main: { tree: mainTree, answer: then }, here: { tree: repo, answer: here } });
}
for (const [name, drawn] of await pageDifferences(pages, pictures)) differences.get(name)?.push(...drawn);

const found = [...differences.values()].flat();
for (const line of reportLines(differences)) console.log(line);
if (found.some((one) => one.startsWith("picture: ")))
  console.log(`Each picture that differs, as main draws it, as this tree does, and marked: ${pictures}`);
if (found.length > 0) process.exitCode = 1;
