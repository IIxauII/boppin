// The scenario lists beside each subject's rule cases (libs/<subject>/scenarios.json), checked by its test inside
// `mise run check`: a scenario a build has names the test that covers it there, or a gap written down with why.
// A test is named by its file and the words of its name, as "website/test/rule-cases.test.ts#reads every rule case".

export const BUILDS = ["worker", "website", "ios", "android"] as const;
export type Build = (typeof BUILDS)[number];

export interface Scenario {
  scenario: string;
  builds: Build[];
  /** The subject's case files the scenario's tests run, if any. */
  cases?: string[];
  /** Optional in the file: a scenario every build has a gap for names no tests. */
  tests?: Partial<Record<Build, string>>;
  gaps?: Partial<Record<Build, string>>;
}

/** What the check reads, by paths relative to the repo's root. */
export interface Repo {
  /** The names in a folder, or none for a folder that isn't there. */
  list(folder: string): string[];
  /** A file's text, or null for a file that isn't there. */
  read(path: string): string | null;
}

const isBuild = (value: unknown): value is Build => BUILDS.some((build) => build === value);

function parsed(repo: Repo, path: string, problems: string[]): unknown {
  const text = repo.read(path);
  if (text === null) {
    problems.push(`${path}: missing`);
    return null;
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    problems.push(`${path}: not JSON (${error instanceof Error ? error.message : String(error)})`);
    return null;
  }
}

/** Each case's builds, by case file: every case names at least one build, and only builds. */
function caseBuilds(repo: Repo, subject: string, problems: string[]): Map<string, Set<Build>> {
  const byFile = new Map<string, Set<Build>>();
  for (const name of repo.list(`libs/${subject}/cases`).filter((file) => file.endsWith(".json"))) {
    const path = `libs/${subject}/cases/${name}`;
    const file = parsed(repo, path, problems) as { cases?: { builds?: unknown }[] } | null;
    if (file === null) continue;
    const builds = new Set<Build>();
    (file.cases ?? []).forEach(({ builds: named }, index) => {
      if (!Array.isArray(named) || named.length === 0 || !named.every((build) => isBuild(build))) {
        problems.push(`${path}: case ${index + 1} names no builds, or one that isn't ${BUILDS.join(", ")}`);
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
function coverProblems(repo: Repo, where: string, { builds, ...entry }: Scenario): string[] {
  const tests = entry.tests ?? {};
  const gaps = entry.gaps ?? {};
  const problems = [...Object.keys(tests), ...Object.keys(gaps)]
    .filter((build) => !builds.some((own) => own === build))
    .map((build) => `${where}: a test or gap for ${build}, which isn't one of its builds`);
  for (const build of builds) {
    const test = tests[build];
    const gap = gaps[build];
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
  scenarios: Scenario[],
  caseFiles: ReadonlyMap<string, Set<Build>>,
): { problems: string[]; covered: Map<string, Set<Build>> } {
  const problems: string[] = [];
  const covered = new Map<string, Set<Build>>();
  for (const [index, entry] of scenarios.entries()) {
    const named = typeof entry.scenario === "string" && entry.scenario !== "";
    const where = `libs/${subject}/scenarios.json, "${named ? entry.scenario : `scenario ${index + 1}`}"`;
    if (!named) problems.push(`${where}: says no scenario`);
    if (!Array.isArray(entry.builds) || entry.builds.length === 0 || !entry.builds.every(isBuild)) {
      problems.push(`${where}: names no builds, or one that isn't ${BUILDS.join(", ")}`);
      continue;
    }
    problems.push(...coverProblems(repo, where, entry));
    for (const name of entry.cases ?? []) {
      if (caseFiles.has(name)) covered.set(name, new Set([...(covered.get(name) ?? []), ...entry.builds]));
      else problems.push(`${where}: names ${name}, which isn't in libs/${subject}/cases`);
    }
  }
  return { problems, covered };
}

function subjectProblems(repo: Repo, subject: string): string[] {
  const problems: string[] = [];
  const caseFiles = caseBuilds(repo, subject, problems);
  const path = `libs/${subject}/scenarios.json`;
  const list = parsed(repo, path, problems) as { scenarios?: unknown } | null;
  if (list === null) return problems;
  if (!Array.isArray(list.scenarios)) return [...problems, `${path}: no "scenarios" list`];
  const { problems: own, covered } = checkList(repo, subject, list.scenarios as Scenario[], caseFiles);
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
