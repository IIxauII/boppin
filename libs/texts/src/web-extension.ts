import { join } from "node:path";
import { type Files, type Language, LANGUAGES, type Text, valuesIn, WRITTEN_BY } from "./text.ts";

export const WEB_EXTENSION = "iosSafariExtension";

export function messageProblems(text: string, language: Language): string[] {
  return valuesIn(text).length > 0 || text.includes("$")
    ? [`a value or a $ in ${language}.json, which the Safari extension would show as it is or drop`]
    : [];
}

export function messages(texts: readonly Text[], folder: string): Files {
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      messagesFile(folder, language),
      `${JSON.stringify(
        Object.fromEntries(texts.map(({ key, text }) => [key, { message: text[language], description: WRITTEN_BY }])),
        null,
        2,
      )}\n`,
    ]),
  );
}

export function messagesFile(folder: string, language: Language): string {
  return join(folder, "_locales", language, "messages.json");
}
