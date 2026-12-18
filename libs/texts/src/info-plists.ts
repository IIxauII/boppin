import { join } from "node:path";
import { known } from "./records.ts";
import { type Files, type Language, LANGUAGES, type Text, valuesIn, WRITTEN_BY } from "./text.ts";

export interface InfoPlist {
  readonly name: string;
  /** By the text a key is written from. */
  readonly keys: Readonly<Record<string, string>>;
}

/**
 * The iOS actions whose title in the share sheet is a text: an Info.plist key each localizes, named by the text it
 * is written from, into `<language>.lproj/InfoPlist.strings` in the action's folder. A text, which names `ios` too,
 * so How to share can't name an action differently from the share sheet.
 */
export const INFO_PLISTS = {
  iosShareLink: { name: "Share boppin link", keys: { shareBoppinLinkTitle: "CFBundleDisplayName" } },
  iosOpen: { name: "Open in boppin", keys: { openInBoppinTitle: "CFBundleDisplayName" } },
} satisfies Record<string, InfoPlist>;

/** An Info.plist shows a text as it is, so a value would show as `{name}`. */
export function infoPlistProblems(plist: InfoPlist, key: string, text: string, language: Language): string[] {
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
export function infoPlistStrings(plist: InfoPlist, texts: readonly Text[], folder: string): Files {
  const header = `/* ${WRITTEN_BY} */`;
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      infoPlistStringsFile(folder, language),
      [
        header,
        ...texts.map(
          ({ key, text }) => `${stringsLiteral(known(plist.keys, key))} = ${stringsLiteral(text[language])};`,
        ),
        "",
      ].join("\n"),
    ]),
  );
}

export function infoPlistStringsFile(folder: string, language: Language): string {
  return join(folder, `${language}.lproj`, "InfoPlist.strings");
}

/** A quoted string as a `.strings` file reads it, a backslash, a quote and a newline escaped as in C. */
function stringsLiteral(text: string): string {
  return `"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("\n", "\\n")}"`;
}
