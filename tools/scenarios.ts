// The scenario lists beside each subject's rule cases (libs/<subject>/scenarios.json), checked by its test inside
// `mise run check`: a scenario a build has names the test that covers it there, or a gap written down with why.
// A test is named by its file and the words of its name, as "website/test/rule-cases.test.ts#reads every rule case".
import { field } from "./json.ts";

export const BUILDS = ["worker", "website", "ios", "android"] as const;
export type Build = (typeof BUILDS)[number];

/** What the check reads, by paths relative to the repo's root. */
export interface Repo {
  /** The names in a folder, or none for a folder that isn't there. */
  readonly list: (folder: string) => readonly string[];
  /** A file's text, or null for a file that isn't there. */
  readonly read: (path: string) => string | null;
}

type Say = (problem: string) => void;

const isBuild = (value: unknown): value is Build => BUILDS.some((build) => build === value);

function parsed(repo: Repo, path: string, say: Say): unknown {
  const text = repo.read(path);
  if (text === null) {
    say(`${path}: missing`);
    return null;
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    say(`${path}: not JSON (${error instanceof Error ? error.message : String(error)})`);
    return null;
  }
}

/** The `cases` of a case file or a scenario: none when it names none. */
function casesOf(value: unknown, where: string, say: Say): unknown[] {
  const cases = field(value, "cases") ?? [];
  if (Array.isArray(cases)) return cases;
  say(`${where}: its "cases" is no list`);
  return [];
}

/** Each case's builds, by case file: every case names at least one build, and only builds. */
function caseBuilds(repo: Repo, subject: string, say: Say): Map<string, Set<Build>> {
  const byFile = new Map<string, Set<Build>>();
  for (const name of repo.list(`libs/${subject}/cases`).filter((file) => file.endsWith(".json"))) {
    const path = `libs/${subject}/cases/${name}`;
    const file = parsed(repo, path, say);
    if (file === null) continue;
    const builds = new Set<Build>();
    casesOf(file, path, say).forEach((one, index) => {
      const named = field(one, "builds");
      if (!Array.isArray(named) || named.length === 0 || !named.every((build) => isBuild(build))) {
        say(`${path}: case ${index + 1} names no builds, or one that isn't ${BUILDS.join(", ")}`);
        return;
      }
      for (const build of named) builds.add(build);
    });
    byFile.set(name, builds);
  }
  return byFile;
}

function testProblems(repo: Repo, where: string, build: Build, test: unknown): string[] {
  if (typeof test !== "string") return [`${where}: ${build}'s test isn't "<file>#<words of its name>"`];
  const at = test.indexOf("#");
  const [path, words] = at < 0 ? [test, ""] : [test.slice(0, at), test.slice(at + 1)];
  if (words.trim() === "") return [`${where}: ${build}'s test "${test}" names no test: "<file>#<words of its name>"`];
  const text = repo.read(path);
  if (text === null) return [`${where}: ${build}'s test file ${path} isn't there`];
  return text.includes(words) ? [] : [`${where}: ${build}'s test file ${path} has no "${words}"`];
}

/** What is wrong with a scenario's tests and gaps: each of its builds has one or the other, and no other build has any. */
function coverProblems(repo: Repo, where: string, builds: readonly Build[], entry: unknown): string[] {
  const tests = field(entry, "tests");
  const gaps = field(entry, "gaps");
  const problems = [...Object.keys(tests ?? {}), ...Object.keys(gaps ?? {})]
    .filter((build) => !builds.some((own) => own === build))
    .map((build) => `${where}: a test or gap for ${build}, which isn't one of its builds`);
  for (const build of builds) {
    const test = field(tests, build);
    const gap = field(gaps, build);
    if (test !== undefined && gap !== undefined) problems.push(`${where}: both a test and a gap for ${build}`);
    else if (test !== undefined) problems.push(...testProblems(repo, where, build, test));
    else if (gap === undefined) problems.push(`${where}: no test for ${build}, and no gap written down`);
    else if (typeof gap !== "string" || gap.trim() === "") problems.push(`${where}: ${build}'s gap says no why`);
  }
  return problems;
}

/** The list's problems, and by case file the builds whose scenarios run its cases. */
function checkList(
  repo: Repo,
  subject: string,
  scenarios: readonly unknown[],
  caseFiles: ReadonlyMap<string, ReadonlySet<Build>>,
): { problems: string[]; covered: Map<string, Set<Build>> } {
  const problems: string[] = [];
  const say = (problem: string) => void problems.push(problem);
  const covered = new Map<string, Set<Build>>();
  for (const [index, entry] of scenarios.entries()) {
    const said = field(entry, "scenario");
    const named = typeof said === "string" && said !== "";
    const where = `libs/${subject}/scenarios.json, "${named ? said : `scenario ${index + 1}`}"`;
    if (!named) problems.push(`${where}: says no scenario`);
    const builds = field(entry, "builds");
    if (!Array.isArray(builds) || builds.length === 0 || !builds.every((build) => isBuild(build))) {
      problems.push(`${where}: names no builds, or one that isn't ${BUILDS.join(", ")}`);
      continue;
    }
    problems.push(...coverProblems(repo, where, builds, entry));
    for (const name of casesOf(entry, where, say)) {
      if (typeof name === "string" && caseFiles.has(name))
        covered.set(name, new Set([...(covered.get(name) ?? []), ...builds]));
      else problems.push(`${where}: names ${String(name)}, which isn't in libs/${subject}/cases`);
    }
  }
  return { problems, covered };
}

function subjectProblems(repo: Repo, subject: string): string[] {
  const problems: string[] = [];
  const say = (problem: string) => void problems.push(problem);
  const caseFiles = caseBuilds(repo, subject, say);
  const path = `libs/${subject}/scenarios.json`;
  const file = parsed(repo, path, say);
  if (file === null) return problems;
  const scenarios = field(file, "scenarios");
  if (!Array.isArray(scenarios)) return [...problems, `${path}: no "scenarios" list`];
  const { problems: own, covered } = checkList(repo, subject, scenarios, caseFiles);
  problems.push(...own);
  for (const [name, builds] of caseFiles) {
    const missing = [...builds].filter((build) => covered.get(name)?.has(build) !== true);
    if (missing.length > 0)
      problems.push(`libs/${subject}/cases/${name}: no scenario in ${path} runs its cases for ${missing.join(", ")}`);
  }
  return problems;
}

/** Every problem with the scenario lists and the cases' builds; none when each is whole. */
export function scenarioProblems(repo: Repo): string[] {
  return repo
    .list("libs")
    .filter(
      (subject) =>
        repo.list(`libs/${subject}/cases`).length > 0 || repo.read(`libs/${subject}/scenarios.json`) !== null,
    )
    .flatMap((subject) => subjectProblems(repo, subject));
}
