import { join } from "node:path";
import { known } from "./records.ts";
import { type Files, type Language, LANGUAGES, type Text, valuesIn, WRITTEN_BY } from "./text.ts";

export interface InfoPlist {
  readonly name: string;
  readonly keys: Readonly<Record<string, string>>;
}

export const INFO_PLISTS = {
  iosShareLink: { name: "Share boppin link", keys: { shareBoppinLinkTitle: "CFBundleDisplayName" } },
  iosOpen: { name: "Open in boppin", keys: { openInBoppinTitle: "CFBundleDisplayName" } },
  iosOpenMusicApp: { name: "Open in my music app", keys: { openInMyMusicAppTitle: "CFBundleDisplayName" } },
} satisfies Record<string, InfoPlist>;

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

function stringsLiteral(text: string): string {
  return `"${text
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("\n", "\\n")
    .replaceAll("\r", "\\r")
    .replaceAll("\t", "\\t")}"`;
}
