import { isObject } from "./records.ts";
import { byCodeUnit, type Files, LANGUAGES, type Text, VALUE, WRITTEN_BY } from "./text.ts";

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

/** Laid out as Xcode saves a String Catalog, so opening it there should change little; not checked on a Mac. */
function xcodeJson(value: unknown, indent = ""): string {
  if (!isObject(value)) return JSON.stringify(value);
  const inner = `${indent}  `;
  const entries = Object.keys(value)
    .toSorted(byXcodeOrder)
    .map((key) => `${inner}${JSON.stringify(key)} : ${xcodeJson(value[key], inner)}`);
  return `{\n${entries.join(",\n")}\n${indent}}`;
}

/** Foundation ignores case and sorts digits as numbers: `songs` before `songTitle`, `step2` before `step10`. */
function byXcodeOrder(a: string, b: string): number {
  const order = a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });
  return order === 0 ? byCodeUnit(a, b) : order;
}

export function swiftRefusals(texts: readonly Text[], path: string): Files {
  const refusals = texts.filter(({ refusal }) => refusal);
  if (refusals.length === 0) return {};
  return {
    [path]: [
      `// ${WRITTEN_BY}`,
      "// swift-format-ignore-file",
      "",
      "extension Texts {",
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
