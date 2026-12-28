import { join } from "node:path";
import { type Files, type Language, LANGUAGES, type Text, VALUE, WRITTEN_BY } from "./text.ts";

const JAVA_KEYWORDS = new Set(
  `abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally
  float for goto if implements import instanceof int interface long native new package private protected public return short
  static strictfp super switch synchronized this throw throws transient try void volatile while true false null`.split(
    /\s+/u,
  ),
);

const KOTLIN_KEYWORDS = new Set("as fun in is object typealias typeof val var when".split(/\s+/u));

export function androidNameProblems(key: string): string[] {
  if (JAVA_KEYWORDS.has(key)) return ["a word Java reserves, which can't name a string resource"];
  if (KOTLIN_KEYWORDS.has(key)) return ["a word Kotlin reserves, which can't name a string resource"];
  return [];
}

/** English has no `values-en/`: Android falls back to `values/`, and reads it as English when it picks a language. */
export function stringsFile(folder: string, language: Language): string {
  return join(folder, language === LANGUAGES[0] ? "values" : `values-${language}`, "strings.xml");
}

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
 * Android's resource compiler trims and collapses whitespace outside double quotes, and reads a leading @ or ? as a
 * reference to another resource.
 */
function androidString(text: string, number: (name: string) => string): string {
  const escaped = text
    .split(VALUE)
    .map((part, index) => (index % 2 === 1 ? number(part) : escapeAndroid(part)))
    .join("");
  if (/^\s|\s$|\s\s|[^\S ]/u.test(text)) return `"${escaped}"`;
  return /^[@?]/u.test(escaped) ? `\\${escaped}` : escaped;
}

function escapeAndroid(text: string): string {
  return text
    .replaceAll("\\", "\\\\")
    .replaceAll("'", "\\'")
    .replaceAll('"', '\\"')
    .replaceAll("\n", "\\n")
    .replaceAll("\r", "\\r")
    .replaceAll("\t", "\\t")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function kotlinNames(values: readonly string[]): string {
  return values.length === 0 ? "emptyList()" : `listOf(${values.map((name) => JSON.stringify(name)).join(", ")})`;
}

export function kotlinRefusals(texts: readonly Text[], path: string): Files {
  const refusals = texts.filter(({ refusal }) => refusal);
  if (refusals.length === 0) return {};
  return {
    [path]: [
      `// ${WRITTEN_BY}`,
      "",
      "package de.boppin",
      "",
      "/** A code missing here is unknown to this boppin app. */",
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
