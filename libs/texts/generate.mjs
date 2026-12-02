// Turns en.json and de.json into each build's texts. Plain JavaScript, not TypeScript, so it runs
// on Node alone and the folder needs no Node types.
//
//   node generate.mjs            write generated/ and the iOS String Catalog
//   node generate.mjs --check    write them, and fail if that changed a file

import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

/** English first: the language boppin is written in, and every build's fallback. */
const LANGUAGES = ["en", "de"];

/**
 * A format is written only once a build reads it. The TypeScript goes into `to`; the String Catalog
 * goes where Xcode compiles it, in the iOS boppin app's folder.
 */
const BUILDS = {
  website: { write: typeScript, path: ({ to }) => join(to, "website.ts") },
  worker: { write: typeScript, path: ({ to }) => join(to, "worker.ts") },
  ios: { write: stringCatalog, path: ({ stringCatalog }) => stringCatalog },
};

const VALUE = /\{([A-Za-z][A-Za-z0-9]*)\}/g;

/**
 * Writes one file for each build a text names, removes the file of a build no text names, and any
 * other file in `to`. Returns the paths it changed, added or removed.
 */
export async function generate({ from, to, stringCatalog }) {
  const texts = await read(from);
  const files = new Map();
  for (const [build, { write, path }] of Object.entries(BUILDS)) {
    const own = texts.filter((text) => text.builds.includes(build));
    files.set(path({ to, stringCatalog }), own.length > 0 ? write(own) : null);
  }
  await mkdir(to, { recursive: true });
  const changed = [];
  for (const file of await readdir(to)) {
    const path = join(to, file);
    if (!files.has(path)) {
      await rm(path, { recursive: true });
      changed.push(path);
    }
  }
  for (const [path, content] of files) {
    const old = await readFile(path, "utf8").catch(() => null);
    if (old === content) continue;
    if (content === null) {
      await rm(path);
    } else {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, content);
    }
    changed.push(path);
  }
  return { changed };
}

/**
 * Every text in en.json's order: `{ key, builds, values, text: { en, de } }`. Throws one error that
 * lists every problem in the files.
 */
async function read(from) {
  const files = {};
  for (const language of LANGUAGES) files[language] = JSON.parse(await readFile(join(from, `${language}.json`), "utf8"));
  const keys = [...new Set(LANGUAGES.flatMap((language) => Object.keys(files[language])))];
  const problems = [];
  const texts = [];
  for (const key of keys) {
    // Not files[language][key] alone: a key such as "constructor" would find Object.prototype's.
    const entries = Object.fromEntries(LANGUAGES.map((language) => [language, Object.hasOwn(files[language], key) ? files[language][key] : undefined]));
    const found = problemsWith(key, entries);
    if (found.length > 0) {
      problems.push(...found.map((problem) => `${key}: ${problem}`));
      continue;
    }
    const [first] = LANGUAGES;
    texts.push({
      key,
      builds: files[first][key].builds,
      values: valuesIn(files[first][key].text),
      text: Object.fromEntries(LANGUAGES.map((language) => [language, files[language][key].text])),
    });
  }
  if (problems.length > 0) throw new Error(`The texts in ${from} have ${problems.length === 1 ? "a problem" : "problems"}:\n${problems.map((problem) => `- ${problem}`).join("\n")}`);
  return texts;
}

function problemsWith(key, entries) {
  // Letters and digits suit every format's names: TypeScript's, the String Catalog's, Android's.
  if (!/^[a-z][A-Za-z0-9]*$/.test(key)) return ["a name of letters and digits, starting with a lowercase letter"];
  const missing = LANGUAGES.filter((language) => entries[language] === undefined);
  if (missing.length > 0) return [`missing in ${missing.map((language) => `${language}.json`).join(" and ")}`];
  const malformed = LANGUAGES.filter((language) => !isEntry(entries[language]));
  if (malformed.length > 0) return malformed.map((language) => `not { "builds": [...], "text": "..." } in ${language}.json`);

  const problems = [];
  for (const language of LANGUAGES) {
    const { builds, text } = entries[language];
    if (builds.length === 0) problems.push(`names no build in ${language}.json`);
    for (const build of builds) if (!Object.hasOwn(BUILDS, build)) problems.push(`${JSON.stringify(build)} in ${language}.json is no build`);
    if (/[{}]/.test(text.replace(VALUE, ""))) problems.push(`a { or } in ${language}.json that isn't a value`);
    // Refused rather than written as %%: whether iOS reads a text with no value as a format depends
    // on the call, so neither spelling is right everywhere.
    if (builds.includes("ios") && text.includes("%")) problems.push(`a % in ${language}.json, which iOS would read as a value`);
  }
  const builds = LANGUAGES.map((language) => [...entries[language].builds].sort().join());
  if (new Set(builds).size > 1) problems.push(`${LANGUAGES.map((language) => `${language}.json`).join(" and ")} name other builds`);

  const values = Object.fromEntries(LANGUAGES.map((language) => [language, valuesIn(entries[language].text)]));
  const lone = LANGUAGES.flatMap((language) => {
    const only = values[language].filter((value) => LANGUAGES.some((other) => !values[other].includes(value)));
    return only.length === 0 ? [] : [`${only.map((value) => `{${value}}`).join(" ")} only in ${language}.json`];
  });
  if (lone.length > 0) problems.push(lone.join(", "));
  return problems;
}

function isEntry(entry) {
  return (
    typeof entry === "object" &&
    entry !== null &&
    Object.keys(entry).sort().join() === "builds,text" &&
    Array.isArray(entry.builds) &&
    entry.builds.every((build) => typeof build === "string") &&
    typeof entry.text === "string"
  );
}

function valuesIn(text) {
  return [...new Set([...text.matchAll(VALUE)].map((match) => match[1]))].sort();
}

function typeScript(texts) {
  const header = "// Written by libs/texts/generate.mjs from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.";
  const types = texts.map(({ key, values }) =>
    values.length === 0 ? `  readonly ${key}: string;` : `  readonly ${key}: (values: { ${values.map((value) => `${value}: string`).join("; ")} }) => string;`,
  );
  const languages = LANGUAGES.map((language) => {
    const entries = texts.map(({ key, values, text }) => `    ${key}: ${values.length === 0 ? JSON.stringify(text[language]) : `(values) => ${expression(text[language])}`},`);
    return [`  ${language}: {`, ...entries, "  },"].join("\n");
  });
  return [
    header,
    "",
    `export type Language = ${LANGUAGES.map((language) => JSON.stringify(language)).join(" | ")};`,
    "",
    "export interface Texts {",
    ...types,
    "}",
    "",
    "export const TEXTS: Readonly<Record<Language, Texts>> = {",
    ...languages,
    "};",
    "",
  ].join("\n");
}

/**
 * Xcode's String Catalog. A value becomes a numbered `%N$@`, numbered in the order of `values` so
 * each language may place it elsewhere; the comment says which number is which value.
 */
function stringCatalog(texts) {
  const strings = Object.fromEntries(
    texts.map(({ key, values, text }) => {
      const number = (name) => `%${values.indexOf(name) + 1}$@`;
      const localizations = Object.fromEntries(
        LANGUAGES.map((language) => [language, { stringUnit: { state: "translated", value: text[language].replace(VALUE, (_, name) => number(name)) } }]),
      );
      const comment = values.length === 0 ? {} : { comment: `${values.map((name) => `${number(name)} is {${name}}`).join(", ")}.` };
      return [key, { ...comment, extractionState: "manual", localizations }];
    }),
  );
  return `${xcodeJson({ sourceLanguage: LANGUAGES[0], strings, version: "1.0" })}\n`;
}

/**
 * JSON laid out as Xcode saves a String Catalog, keys sorted and `" : "` between key and value, so
 * opening it in Xcode should change little. Unchecked on a Mac: if Xcode does change it, the check
 * fails and `generate` puts it back.
 */
function xcodeJson(value, indent = "") {
  if (typeof value !== "object" || value === null) return JSON.stringify(value);
  const inner = `${indent}  `;
  const entries = Object.keys(value)
    .sort(byXcodeOrder)
    .map((key) => `${inner}${JSON.stringify(key)} : ${xcodeJson(value[key], inner)}`);
  return `{\n${entries.join(",\n")}\n${indent}}`;
}

/** Foundation's sorted keys: case ignored and digits by number (`songs` before `songTitle`, `step2` before `step10`). */
function byXcodeOrder(a, b) {
  return a.localeCompare(b, "en", { numeric: true, sensitivity: "base" }) || (a < b ? -1 : a > b ? 1 : 0);
}

/** `Hi {name}!` as `"Hi " + values.name + "!"`. */
function expression(text) {
  return text
    .split(VALUE)
    .map((part, index) => (index % 2 === 1 ? `values.${part}` : part === "" ? null : JSON.stringify(part)))
    .filter((part) => part !== null)
    .join(" + ");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const root = join(here, "../..");
  try {
    const { changed } = await generate({
      from: here,
      to: join(here, "generated"),
      // BoppinKit's, not the app's: the Share entry reads the same texts, and BoppinKit's tests can.
      stringCatalog: join(root, "ios/BoppinKit/Sources/BoppinKit/Localizable.xcstrings"),
    });
    if (process.argv.includes("--check") && changed.length > 0) {
      const files = changed.map((path) => relative(root, path)).join(", ");
      console.error(`The written texts didn't match en.json and de.json: ${files}. They are rewritten now: commit them.`);
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
