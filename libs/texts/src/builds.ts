import { join } from "node:path";
import { kotlinRefusals, stringResources, stringsFile } from "./android.ts";
import { type InfoPlist, INFO_PLISTS, infoPlistStrings, infoPlistStringsFile } from "./info-plists.ts";
import { stringCatalog, swiftRefusals } from "./ios.ts";
import { known } from "./records.ts";
import { fieldFile, metadata, type Store, STORES } from "./stores.ts";
import { type Files, LANGUAGES, type Text } from "./text.ts";
import { typeScript } from "./typescript.ts";
import { messages, messagesFile, WEB_EXTENSION } from "./web-extension.ts";

export type Paths = Record<
  | "to"
  | "stringCatalog"
  | "iosRefusals"
  | "androidResources"
  | "androidRefusals"
  | typeof WEB_EXTENSION
  | keyof typeof STORES
  | keyof typeof INFO_PLISTS,
  string
>;

export const BUILDS: Record<string, { write: (texts: readonly Text[], paths: Paths) => Files }> = {
  website: { write: (texts, { to }) => ({ [join(to, "website.ts")]: typeScript(texts) }) },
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
  [WEB_EXTENSION]: { write: (texts, paths) => messages(texts, paths[WEB_EXTENSION]) },
  ...Object.fromEntries(
    Object.entries(STORES).map(([build, store]: readonly [string, Store]) => [
      build,
      { write: (texts, paths) => metadata(store, texts, known(paths, build)) },
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(INFO_PLISTS).map(([build, plist]: readonly [string, InfoPlist]) => [
      build,
      { write: (texts, paths) => infoPlistStrings(plist, texts, known(paths, build)) },
    ]),
  ),
};

/**
 * `generate` deletes every file at or under these paths that it doesn't write, so a folder that also holds files made
 * by hand is never named whole.
 */
export function owned(paths: Paths): string[] {
  const fields = Object.entries(STORES).flatMap(([build, store]: readonly [string, Store]) =>
    Object.values(store.fields).flatMap(({ file }) =>
      LANGUAGES.map((language) => fieldFile(known(paths, build), language, file)),
    ),
  );
  const strings = LANGUAGES.map((language) => stringsFile(paths.androidResources, language));
  const plists = Object.keys(INFO_PLISTS).flatMap((build) =>
    LANGUAGES.map((language) => infoPlistStringsFile(known(paths, build), language)),
  );
  const webExtension = LANGUAGES.map((language) => messagesFile(paths[WEB_EXTENSION], language));
  return [
    paths.to,
    paths.stringCatalog,
    paths.iosRefusals,
    paths.androidRefusals,
    ...strings,
    ...fields,
    ...plists,
    ...webExtension,
  ];
}
