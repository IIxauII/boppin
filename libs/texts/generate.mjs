// Turns en.json and de.json into each build's texts. Plain JavaScript, not TypeScript, so it runs
// on Node alone and the folder needs no Node types.
//
//   node generate.mjs            write generated/, the iOS String Catalog, the iOS actions' InfoPlist.strings, Android's string resources, each app's table of refusals and both stores' fastlane/metadata/
//   node generate.mjs --check    write them, and fail if that changed a file

import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

/** English first: the language boppin is written in, and every build's fallback. */
const LANGUAGES = ["en", "de"];

const WRITTEN_BY =
  "Written by libs/texts/generate.mjs from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.";

/**
 * Each store's listing, as fastlane reads it: one file per field and language, named by the field
 * (deliver for the App Store, supply for Google Play). A field names the text it is written from,
 * which may serve both stores, and the store's limit for it.
 */
const STORES = {
  appStore: {
    name: "the App Store",
    fields: {
      appStoreName: { file: "name", limit: 30 },
      appStoreSubtitle: { file: "subtitle", limit: 30 },
      appStorePromotionalText: { file: "promotional_text", limit: 170 },
      storeDescription: { file: "description", limit: 4000 },
      storeReleaseNote: { file: "release_notes", limit: 4000 },
      appStoreKeywords: { file: "keywords", limit: 100, inBytes: true },
      privacyUrl: { file: "privacy_url" },
      supportUrl: { file: "support_url" },
    },
  },
  googlePlay: {
    name: "Google Play",
    fields: {
      googlePlayName: { file: "title", limit: 30 },
      googlePlayShortDescription: { file: "short_description", limit: 80 },
      storeDescription: { file: "full_description", limit: 4000 },
      // supply sends default.txt as the change notes of any version code with no file of its own.
      storeReleaseNote: { file: "changelogs/default", limit: 500 },
    },
  },
};

/**
 * The iOS actions whose title in the share sheet is a text: an Info.plist key each localizes, named by the text it
 * is written from, into `<language>.lproj/InfoPlist.strings` in the action's folder. A text, which names `ios` too,
 * so How to share can't name an action differently from the share sheet.
 */
const INFO_PLISTS = {
  iosShareLink: { name: "Share boppin link", keys: { shareBoppinLinkTitle: "CFBundleDisplayName" } },
  iosOpen: { name: "Open in boppin", keys: { openInBoppinTitle: "CFBundleDisplayName" } },
};

/** App Store Connect and Google Play name the languages alike. */
const STORE_LANGUAGES = { en: "en-US", de: "de-DE" };

/**
 * A format is written only once a build reads it. The TypeScript goes into `to`; the String Catalog
 * goes where Xcode compiles it, in the iOS boppin app's folder; Android's string resources into the
 * Android boppin app's resource folder; each store's listing into the metadata folder its app's
 * fastlane reads, given under the store's name.
 */
const BUILDS = {
  website: { write: (texts, { to }) => ({ [join(to, "website.ts")]: typeScript(texts) }) },
  worker: { write: (texts, { to }) => ({ [join(to, "worker.ts")]: typeScript(texts) }) },
  // The store listing's images: their headlines and the words on their drawn screens (tools/listing/).
  listing: { write: (texts, { to }) => ({ [join(to, "listing.ts")]: typeScript(texts) }) },
  ios: {
    write: (texts, paths) => ({
      [paths.stringCatalog]: stringCatalog(texts),
      ...swiftRefusals(texts, paths.iosRefusals),
    }),
  },
  android: {
    write: (texts, paths) => ({
      ...Object.fromEntries(
        LANGUAGES.map((language) => [stringsFile(paths.androidResources, language), stringResources(texts, language)]),
      ),
      ...kotlinRefusals(texts, paths.androidRefusals),
    }),
  },
  ...Object.fromEntries(
    Object.entries(STORES).map(([build, store]) => [
      build,
      { write: (texts, paths) => metadata(store, texts, paths[build]) },
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(INFO_PLISTS).map(([build, plist]) => [
      build,
      { write: (texts, paths) => infoPlistStrings(plist, texts, paths[build]) },
    ]),
  ),
};

const VALUE = /\{([A-Za-z][A-Za-z0-9]*)\}/g;

/**
 * Writes the files of each build a text names into `paths`: `to`, `stringCatalog`, `iosRefusals`,
 * `androidResources`, `androidRefusals`, `appStore`, `googlePlay` and each action's folder, as `iosShareLink` and
 * `iosOpen`. `to`, the String Catalog and the refusal tables are the script's alone, and so are each language's `strings.xml`, each store
 * field's file and each action's `InfoPlist.strings`: any other file of theirs is removed, so is the
 * file of a build no text names. Returns the paths it changed, added or
 * removed.
 */
export async function generate({ from, ...paths }) {
  const texts = await read(from);
  const files = new Map();
  for (const [build, { write }] of Object.entries(BUILDS)) {
    const own = texts.filter((text) => text.builds.includes(build));
    if (own.length > 0) for (const [path, content] of Object.entries(write(own, paths))) files.set(path, content);
  }
  const changed = [];
  for (const path of await filesIn(owned(paths))) {
    if (files.has(path)) continue;
    await rm(path);
    changed.push(path);
  }
  for (const [path, content] of files) {
    const old = await readFile(path, "utf8").catch(() => null);
    if (old === content) continue;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content);
    changed.push(path);
  }
  return { changed };
}

/**
 * In a store's folder only the fields' files, not the whole folder: fastlane keeps the listing's
 * images, one version code's change notes and the store's settings there too. In Android's resource
 * folder only `strings.xml`: the app's themes, drawings and other resources live beside it. In an
 * action's folder only `InfoPlist.strings`: its code and Info.plist live beside it.
 */
function owned(paths) {
  const fields = Object.entries(STORES).flatMap(([build, store]) =>
    Object.values(store.fields).flatMap(({ file }) =>
      LANGUAGES.map((language) => fieldFile(paths[build], language, file)),
    ),
  );
  const strings = LANGUAGES.map((language) => stringsFile(paths.androidResources, language));
  const plists = Object.keys(INFO_PLISTS).flatMap((build) =>
    LANGUAGES.map((language) => infoPlistStringsFile(paths[build], language)),
  );
  return [paths.to, paths.stringCatalog, paths.iosRefusals, paths.androidRefusals, ...strings, ...fields, ...plists];
}

/** Every file at or under the paths, once each. */
async function filesIn(paths) {
  const files = new Set();
  for (const path of paths) {
    const stats = await stat(path).catch(() => null);
    if (stats?.isFile()) files.add(path);
    if (!stats?.isDirectory()) continue;
    for (const entry of await readdir(path, { recursive: true, withFileTypes: true }))
      if (entry.isFile()) files.add(join(entry.parentPath, entry.name));
  }
  return files;
}

/**
 * Every text in en.json's order: `{ key, builds, refusal, values, text: { en, de } }`. Throws one error that
 * lists every problem in the files.
 */
async function read(from) {
  const files = {};
  for (const language of LANGUAGES)
    files[language] = JSON.parse(await readFile(join(from, `${language}.json`), "utf8"));
  const keys = [...new Set(LANGUAGES.flatMap((language) => Object.keys(files[language])))];
  const problems = [];
  const texts = [];
  for (const key of keys) {
    // Not files[language][key] alone: a key such as "constructor" would find Object.prototype's.
    const entries = Object.fromEntries(
      LANGUAGES.map((language) => [language, Object.hasOwn(files[language], key) ? files[language][key] : undefined]),
    );
    const found = problemsWith(key, entries);
    if (found.length > 0) {
      problems.push(...found.map((problem) => `${key}: ${problem}`));
      continue;
    }
    const [first] = LANGUAGES;
    texts.push({
      key,
      builds: files[first][key].builds,
      refusal: files[first][key].refusal === true,
      values: valuesIn(files[first][key].text),
      text: Object.fromEntries(LANGUAGES.map((language) => [language, files[language][key].text])),
    });
  }
  if (problems.length > 0)
    throw new Error(
      `The texts in ${from} have ${problems.length === 1 ? "a problem" : "problems"}:\n${problems.map((problem) => `- ${problem}`).join("\n")}`,
    );
  return texts;
}

function problemsWith(key, entries) {
  // Letters and digits suit every format's names: TypeScript's, the String Catalog's, Android's.
  if (!/^[a-z][A-Za-z0-9]*$/.test(key)) return ["a name of letters and digits, starting with a lowercase letter"];
  const missing = LANGUAGES.filter((language) => entries[language] === undefined);
  if (missing.length > 0) return [`missing in ${missing.map((language) => `${language}.json`).join(" and ")}`];
  const malformed = LANGUAGES.filter((language) => !isEntry(entries[language]));
  if (malformed.length > 0)
    return malformed.map(
      (language) => `not { "builds": [...], "text": "..." } in ${language}.json, with an optional "refusal": true`,
    );

  const problems = [];
  for (const language of LANGUAGES) {
    const { builds, text } = entries[language];
    if (builds.length === 0) problems.push(`names no build in ${language}.json`);
    for (const build of builds)
      if (!Object.hasOwn(BUILDS, build)) problems.push(`${JSON.stringify(build)} in ${language}.json is no build`);
    for (const build of builds.filter((build) => Object.hasOwn(STORES, build)))
      problems.push(...storeProblems(STORES[build], key, text, language));
    for (const build of builds.filter((build) => Object.hasOwn(INFO_PLISTS, build)))
      problems.push(...infoPlistProblems(INFO_PLISTS[build], key, text, language));
    if (/[{}]/.test(text.replace(VALUE, ""))) problems.push(`a { or } in ${language}.json that isn't a value`);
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

  const values = Object.fromEntries(LANGUAGES.map((language) => [language, valuesIn(entries[language].text)]));
  const lone = LANGUAGES.flatMap((language) => {
    const only = values[language].filter((value) => LANGUAGES.some((other) => !values[other].includes(value)));
    return only.length === 0 ? [] : [`${only.map((value) => `{${value}}`).join(" ")} only in ${language}.json`];
  });
  if (lone.length > 0) problems.push(lone.join(", "));
  return problems;
}

/** A store shows a text as it is, so a value would show as `{name}`; and each field has its limit. */
function storeProblems(store, key, text, language) {
  if (!Object.hasOwn(store.fields, key)) {
    return [
      `no field of ${store.name}'s listing, named in ${language}.json: those are ${Object.keys(store.fields).join(", ")}`,
    ];
  }
  const problems = [];
  if (valuesIn(text).length > 0) problems.push(`a value in ${language}.json, which ${store.name} would show as it is`);
  const { file, limit, inBytes } = store.fields[key];
  const length = inBytes ? new TextEncoder().encode(text).length : [...text].length;
  if (length > limit)
    problems.push(
      `${length} ${inBytes ? "bytes" : "characters"} in ${language}.json, over ${store.name}'s ${limit} for ${file}`,
    );
  return problems;
}

/** An Info.plist shows a text as it is, so a value would show as `{name}`. */
function infoPlistProblems(plist, key, text, language) {
  if (!Object.hasOwn(plist.keys, key)) {
    return [
      `no key of ${plist.name}'s Info.plist, named in ${language}.json: those are ${Object.keys(plist.keys).join(", ")}`,
    ];
  }
  return valuesIn(text).length > 0
    ? [`a value in ${language}.json, which ${plist.name}'s Info.plist would show as it is`]
    : [];
}

/** Each language's `InfoPlist.strings`, which Xcode compiles into the action's `<language>.lproj/`. */
function infoPlistStrings(plist, texts, folder) {
  const header = `/* ${WRITTEN_BY} */`;
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      infoPlistStringsFile(folder, language),
      [
        header,
        ...texts.map(({ key, text }) => `${stringsLiteral(plist.keys[key])} = ${stringsLiteral(text[language])};`),
        "",
      ].join("\n"),
    ]),
  );
}

function infoPlistStringsFile(folder, language) {
  return join(folder, `${language}.lproj`, "InfoPlist.strings");
}

/** A quoted string as a `.strings` file reads it, a backslash, a quote and a newline escaped as in C. */
function stringsLiteral(text) {
  return `"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("\n", "\\n")}"`;
}

/** fastlane's `<language>/<field>.txt` for each field with a text, with no newline after it: supply sends a file as it is. */
function metadata(store, texts, folder) {
  return Object.fromEntries(
    texts.flatMap(({ key, text }) =>
      LANGUAGES.map((language) => [fieldFile(folder, language, store.fields[key].file), text[language]]),
    ),
  );
}

function fieldFile(folder, language, file) {
  return join(folder, STORE_LANGUAGES[language], `${file}.txt`);
}

const JAVA_KEYWORDS = new Set(
  `abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally
  float for goto if implements import instanceof int interface long native new package private protected public return short
  static strictfp super switch synchronized this throw throws transient try void volatile while true false null`.split(
    /\s+/,
  ),
);

/**
 * English in `values/`, the resources Android falls back to: a device whose languages name neither
 * gets English. Android reads that folder as English when it picks from the device's order.
 */
function stringsFile(folder, language) {
  return join(folder, language === LANGUAGES[0] ? "values" : `values-${language}`, "strings.xml");
}

/**
 * Android's string resources in one language. A value becomes a numbered `%N$s`, numbered as in the
 * String Catalog; the comment above the text says which number is which value.
 */
function stringResources(texts, language) {
  const strings = texts.flatMap(({ key, values, text }) => {
    const number = (name) => `%${values.indexOf(name) + 1}$s`;
    const comment =
      values.length === 0 ? [] : [`    <!-- ${values.map((name) => `${number(name)} is {${name}}`).join(", ")}. -->`];
    return [...comment, `    <string name="${key}">${androidString(text[language], number)}</string>`];
  });
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<!-- ${WRITTEN_BY} -->`,
    "<resources>",
    ...strings,
    "</resources>",
    "",
  ].join("\n");
}

/**
 * A text as Android's resource compiler reads it back: escaped where a character means something to
 * it, and in double quotes when it holds whitespace the compiler would otherwise trim or collapse
 * into one space. A leading @ or ? would make it a reference to another resource.
 */
function androidString(text, number) {
  const escaped = text
    .split(VALUE)
    .map((part, index) => (index % 2 === 1 ? number(part) : escapeAndroid(part)))
    .join("");
  const notAReference = /^[@?]/.test(escaped) ? `\\${escaped}` : escaped;
  return /^\s|\s$|\s\s|[^\S ]/.test(text) ? `"${notAReference}"` : notAReference;
}

function escapeAndroid(text) {
  return text
    .replaceAll("\\", "\\\\")
    .replaceAll("'", "\\'")
    .replaceAll('"', '\\"')
    .replaceAll("\n", "\\n")
    .replaceAll("\t", "\\t")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;");
}

/** A refusal is marked `"refusal": true`: the code a refusal is answered with, and the name of its text. */
function isEntry(entry) {
  const keys = typeof entry === "object" && entry !== null ? Object.keys(entry).sort().join() : "";
  return (
    (keys === "builds,text" || (keys === "builds,refusal,text" && entry.refusal === true)) &&
    Array.isArray(entry.builds) &&
    entry.builds.every((build) => typeof build === "string") &&
    typeof entry.text === "string"
  );
}

function valuesIn(text) {
  return [...new Set([...text.matchAll(VALUE)].map((match) => match[1]))].sort(byCodeUnit);
}

function typeScript(texts) {
  const header = `// ${WRITTEN_BY}`;
  const types = texts.map(({ key, values }) =>
    values.length === 0
      ? `  readonly ${key}: string;`
      : `  readonly ${key}: (values: { ${values.map((value) => `${value}: string`).join("; ")} }) => string;`,
  );
  const languages = LANGUAGES.map((language) => {
    const entries = texts.map(
      ({ key, values, text }) =>
        `    ${key}: ${values.length === 0 ? JSON.stringify(text[language]) : `(values) => ${expression(text[language])}`},`,
    );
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
        LANGUAGES.map((language) => [
          language,
          { stringUnit: { state: "translated", value: text[language].replace(VALUE, (_, name) => number(name)) } },
        ]),
      );
      const comment =
        values.length === 0 ? {} : { comment: `${values.map((name) => `${number(name)} is {${name}}`).join(", ")}.` };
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
  const order = a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });
  return order === 0 ? byCodeUnit(a, b) : order;
}

/** The order `sort()` gives strings. */
export function byCodeUnit(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The refusals the iOS boppin app has a text for, by code, with the value names each text holds in the String
 * Catalog's order. `Texts.says` picks a refusal's text by it; a code missing here is unknown to the app.
 */
function swiftRefusals(texts, path) {
  const refusals = texts.filter(({ refusal }) => refusal);
  if (refusals.length === 0) return {};
  return {
    [path]: [
      `// ${WRITTEN_BY}`,
      "// swift-format-ignore-file",
      "",
      "extension Texts {",
      "    /// The value names each refusal's text holds, in the String Catalog's order: sorted, as `%1$@`, `%2$@`.",
      "    /// A code missing here is unknown to this boppin app.",
      "    static let refusalValues: [String: [String]] = [",
      ...refusals.map(
        ({ key, values }) =>
          `        ${JSON.stringify(key)}: [${values.map((name) => JSON.stringify(name)).join(", ")}],`,
      ),
      "    ]",
      "}",
      "",
    ].join("\n"),
  };
}

/** The same for the Android boppin app, each code with its string resource. */
function kotlinRefusals(texts, path) {
  const refusals = texts.filter(({ refusal }) => refusal);
  if (refusals.length === 0) return {};
  const names = (values) =>
    values.length === 0 ? "emptyList()" : `listOf(${values.map((name) => JSON.stringify(name)).join(", ")})`;
  return {
    [path]: [
      `// ${WRITTEN_BY}`,
      "",
      "package de.boppin",
      "",
      "/**",
      " * Each refusal's text and the value names it holds, in the string resource's order: sorted, as `%1$s`, `%2$s`. A code",
      " * missing here is unknown to this boppin app.",
      " */",
      "internal val refusalTexts: Map<String, Pair<Int, List<String>>> =",
      "    mapOf(",
      ...refusals.map(({ key, values }) => `        ${JSON.stringify(key)} to (R.string.${key} to ${names(values)}),`),
      "    )",
      "",
    ].join("\n"),
  };
}

/** `Hi {name}!` as `"Hi " + values.name + "!"`. */
function expression(text) {
  return text
    .split(VALUE)
    .map((part, index) => (index % 2 === 1 ? `values.${part}` : part === "" ? null : JSON.stringify(part)))
    .filter((part) => part !== null)
    .join(" + ");
}

if (process.argv[1] === import.meta.filename) {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const root = join(here, "../..");
  try {
    const { changed } = await generate({
      from: here,
      to: join(here, "generated"),
      // BoppinKit's, not the app's: the Share entry reads the same texts, and BoppinKit's tests can.
      stringCatalog: join(root, "ios/BoppinKit/Sources/BoppinKit/Localizable.xcstrings"),
      iosRefusals: join(root, "ios/BoppinKit/Sources/BoppinKit/RefusalTexts.swift"),
      androidResources: join(root, "android/app/src/main/res"),
      androidRefusals: join(root, "android/app/src/main/kotlin/de/boppin/RefusalTexts.kt"),
      // Where deliver and supply look by default, run from the app's folder.
      appStore: join(root, "ios/fastlane/metadata"),
      googlePlay: join(root, "android/fastlane/metadata/android"),
      iosShareLink: join(root, "ios/ShareLink"),
      iosOpen: join(root, "ios/Open"),
    });
    if (process.argv.includes("--check") && changed.length > 0) {
      const files = changed.map((path) => relative(root, path)).join(", ");
      console.error(
        `The written texts didn't match en.json and de.json: ${files}. They are rewritten now: commit them.`,
      );
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
