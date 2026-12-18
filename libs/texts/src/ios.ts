import { isObject } from "./records.ts";
import { byCodeUnit, type Files, LANGUAGES, type Text, VALUE, WRITTEN_BY } from "./text.ts";

/**
 * Xcode's String Catalog. A value becomes a numbered `%N$@`, numbered in the order of `values` so
 * each language may place it elsewhere; the comment says which number is which value.
 */
export function stringCatalog(texts: readonly Text[]): string {
  const strings = Object.fromEntries(
    texts.map(({ key, values, text }) => {
      const number = (name: string) => `%${values.indexOf(name) + 1}$@`;
      const localizations = Object.fromEntries(
        LANGUAGES.map((language) => [
          language,
          {
            stringUnit: {
              state: "translated",
              value: text[language].replaceAll(VALUE, (_, name: string) => number(name)),
            },
          },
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
function xcodeJson(value: unknown, indent = ""): string {
  if (!isObject(value)) return JSON.stringify(value);
  const inner = `${indent}  `;
  const entries = Object.keys(value)
    .toSorted(byXcodeOrder)
    .map((key) => `${inner}${JSON.stringify(key)} : ${xcodeJson(value[key], inner)}`);
  return `{\n${entries.join(",\n")}\n${indent}}`;
}

/** Foundation's sorted keys: case ignored and digits by number (`songs` before `songTitle`, `step2` before `step10`). */
function byXcodeOrder(a: string, b: string): number {
  const order = a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });
  return order === 0 ? byCodeUnit(a, b) : order;
}

/**
 * The refusals the iOS boppin app has a text for, by code, with the value names each text holds in the String
 * Catalog's order. `Texts.says` picks a refusal's text by it; a code missing here is unknown to the app.
 */
export function swiftRefusals(texts: readonly Text[], path: string): Files {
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
