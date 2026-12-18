import { join } from "node:path";
import { type Files, type Language, LANGUAGES, type Text, VALUE, WRITTEN_BY } from "./text.ts";

const JAVA_KEYWORDS = new Set(
  `abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally
  float for goto if implements import instanceof int interface long native new package private protected public return short
  static strictfp super switch synchronized this throw throws transient try void volatile while true false null`.split(
    /\s+/u,
  ),
);

/** R.string.<name> is a Java field. */
export function androidNameProblems(key: string): string[] {
  return JAVA_KEYWORDS.has(key) ? ["a word Java reserves, which can't name a string resource"] : [];
}

/**
 * English in `values/`, the resources Android falls back to: a device whose languages name neither
 * gets English. Android reads that folder as English when it picks from the device's order.
 */
export function stringsFile(folder: string, language: Language): string {
  return join(folder, language === LANGUAGES[0] ? "values" : `values-${language}`, "strings.xml");
}

/**
 * Android's string resources in one language. A value becomes a numbered `%N$s`, numbered as in the
 * String Catalog; the comment above the text says which number is which value.
 */
export function stringResources(texts: readonly Text[], language: Language): string {
  const strings = texts.flatMap(({ key, values, text }) => {
    const number = (name: string) => `%${values.indexOf(name) + 1}$s`;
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
function androidString(text: string, number: (name: string) => string): string {
  const escaped = text
    .split(VALUE)
    .map((part, index) => (index % 2 === 1 ? number(part) : escapeAndroid(part)))
    .join("");
  const notAReference = /^[@?]/u.test(escaped) ? `\\${escaped}` : escaped;
  return /^\s|\s$|\s\s|[^\S ]/u.test(text) ? `"${notAReference}"` : notAReference;
}

function escapeAndroid(text: string): string {
  return text
    .replaceAll("\\", "\\\\")
    .replaceAll("'", "\\'")
    .replaceAll('"', '\\"')
    .replaceAll("\n", "\\n")
    .replaceAll("\t", "\\t")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;");
}

function kotlinNames(values: readonly string[]): string {
  return values.length === 0 ? "emptyList()" : `listOf(${values.map((name) => JSON.stringify(name)).join(", ")})`;
}

/** The refusals the Android boppin app has a text for, as `swiftRefusals` writes the iOS one's, each code with its string resource. */
export function kotlinRefusals(texts: readonly Text[], path: string): Files {
  const refusals = texts.filter(({ refusal }) => refusal);
  if (refusals.length === 0) return {};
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
      ...refusals.map(
        ({ key, values }) => `        ${JSON.stringify(key)} to (R.string.${key} to ${kotlinNames(values)}),`,
      ),
      "    )",
      "",
    ].join("\n"),
  };
}
