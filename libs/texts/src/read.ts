import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { JAVA_KEYWORDS } from "./android.ts";
import { BUILDS } from "./builds.ts";
import { INFO_PLISTS, type InfoPlist, infoPlistProblems } from "./info-plists.ts";
import { isObject, own } from "./records.ts";
import { type Store, storeProblems, STORES } from "./stores.ts";
import { byCodeUnit, type Language, LANGUAGES, perLanguage, type Text, VALUE, valuesIn } from "./text.ts";

/** What a texts file holds under a text's name. A refusal's name is also the code it is answered with. */
interface Entry {
  builds: string[];
  refusal?: true;
  text: string;
}

/** Every text in en.json's order. Throws at a file that holds no texts at all, else one error that lists every problem. */
export async function read(from: string): Promise<Text[]> {
  const files = { en: await readEntries(from, "en"), de: await readEntries(from, "de") };
  const keys = [...new Set(LANGUAGES.flatMap((language) => Object.keys(files[language])))];
  const problems: string[] = [];
  const texts: Text[] = [];
  for (const key of keys) {
    const found = textOf(
      key,
      perLanguage((language) => own(files[language], key)),
    );
    if ("problems" in found) problems.push(...found.problems.map((problem) => `${key}: ${problem}`));
    else texts.push(found);
  }
  if (problems.length > 0)
    throw new Error(
      `The texts in ${from} have ${problems.length === 1 ? "a problem" : "problems"}:\n${problems.map((problem) => `- ${problem}`).join("\n")}`,
    );
  return texts;
}

async function readEntries(from: string, language: Language): Promise<Record<string, unknown>> {
  const path = join(from, `${language}.json`);
  const entries: unknown = JSON.parse(await readFile(path, "utf8"));
  if (!isObject(entries)) throw new Error(`${path} isn't an object of texts`);
  return entries;
}

/** The text its entries make, or every problem that keeps them from making one. */
function textOf(key: string, entries: Record<Language, unknown>): Text | { problems: string[] } {
  // Letters and digits suit every format's names: TypeScript's, the String Catalog's, Android's.
  if (!/^[a-z][A-Za-z0-9]*$/u.test(key))
    return { problems: ["a name of letters and digits, starting with a lowercase letter"] };
  const missing = LANGUAGES.filter((language) => entries[language] === undefined);
  if (missing.length > 0)
    return { problems: [`missing in ${missing.map((language) => `${language}.json`).join(" and ")}`] };
  if (!areEntries(entries))
    return {
      problems: LANGUAGES.filter((language) => !isEntry(entries[language])).map(
        (language) => `not { "builds": [...], "text": "..." } in ${language}.json, with an optional "refusal": true`,
      ),
    };
  const problems = problemsWith(key, entries);
  if (problems.length > 0) return { problems };
  const { builds, refusal, text } = entries[LANGUAGES[0]];
  return {
    key,
    builds,
    refusal: refusal === true,
    values: valuesIn(text),
    text: perLanguage((language) => entries[language].text),
  };
}

function problemsWith(key: string, entries: Record<Language, Entry>): string[] {
  const problems: string[] = [];
  for (const language of LANGUAGES) {
    const { builds, text } = entries[language];
    if (builds.length === 0) problems.push(`names no build in ${language}.json`);
    for (const build of builds)
      if (!Object.hasOwn(BUILDS, build)) problems.push(`${JSON.stringify(build)} in ${language}.json is no build`);
    for (const build of builds) {
      const store = own<Store>(STORES, build);
      if (store !== undefined) problems.push(...storeProblems(store, key, text, language));
    }
    for (const build of builds) {
      const plist = own<InfoPlist>(INFO_PLISTS, build);
      if (plist !== undefined) problems.push(...infoPlistProblems(plist, key, text, language));
    }
    if (/[{}]/u.test(text.replaceAll(VALUE, ""))) problems.push(`a { or } in ${language}.json that isn't a value`);
    // Refused rather than written as %%: whether iOS reads a text with no value as a format depends
    // on the call, so neither spelling is right everywhere.
    if (builds.includes("ios") && text.includes("%"))
      problems.push(`a % in ${language}.json, which iOS would read as a value`);
    if (builds.includes("android") && text.includes("%"))
      problems.push(`a % in ${language}.json, which Android would read as a value`);
  }
  // R.string.<name> is a Java field.
  if (entries[LANGUAGES[0]].builds.includes("android") && JAVA_KEYWORDS.has(key))
    problems.push("a word Java reserves, which can't name a string resource");
  const builds = LANGUAGES.map((language) => [...entries[language].builds].sort(byCodeUnit).join());
  if (new Set(builds).size > 1)
    problems.push(`${LANGUAGES.map((language) => `${language}.json`).join(" and ")} name other builds`);
  const refusalIn = LANGUAGES.filter((language) => entries[language].refusal === true);
  if (refusalIn.length > 0 && refusalIn.length < LANGUAGES.length)
    problems.push(`a refusal in ${refusalIn.map((language) => `${language}.json`).join(" and ")} only`);

  const values = perLanguage((language) => valuesIn(entries[language].text));
  const lone = LANGUAGES.flatMap((language) => {
    const only = values[language].filter((value) => LANGUAGES.some((other) => !values[other].includes(value)));
    return only.length === 0 ? [] : [`${only.map((value) => `{${value}}`).join(" ")} only in ${language}.json`];
  });
  if (lone.length > 0) problems.push(lone.join(", "));
  return problems;
}

function isEntry(entry: unknown): entry is Entry {
  if (!isObject(entry)) return false;
  const keys = Object.keys(entry).sort().join();
  return (
    (keys === "builds,text" || (keys === "builds,refusal,text" && entry.refusal === true)) &&
    Array.isArray(entry.builds) &&
    entry.builds.every((build: unknown) => typeof build === "string") &&
    typeof entry.text === "string"
  );
}

function areEntries(entries: Record<Language, unknown>): entries is Record<Language, Entry> {
  return LANGUAGES.every((language) => isEntry(entries[language]));
}
