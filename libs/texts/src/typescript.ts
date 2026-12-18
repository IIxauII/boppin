import { LANGUAGES, type Text, VALUE, WRITTEN_BY } from "./text.ts";

export function typeScript(texts: readonly Text[]): string {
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

/** `Hi {name}!` as `"Hi " + values.name + "!"`. */
function expression(text: string): string {
  return text
    .split(VALUE)
    .map((part, index) => (index % 2 === 1 ? `values.${part}` : part === "" ? null : JSON.stringify(part)))
    .filter((part) => part !== null)
    .join(" + ");
}
