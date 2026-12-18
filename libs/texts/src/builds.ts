import { join } from "node:path";
import { kotlinRefusals, stringResources, stringsFile } from "./android.ts";
import { type InfoPlist, INFO_PLISTS, infoPlistStrings, infoPlistStringsFile } from "./info-plists.ts";
import { stringCatalog, swiftRefusals } from "./ios.ts";
import { known } from "./records.ts";
import { fieldFile, metadata, type Store, STORES } from "./stores.ts";
import { type Files, LANGUAGES, type Text } from "./text.ts";
import { typeScript } from "./typescript.ts";

/** Where the written texts go: one folder for each store and each action, under its name, and the rest by format. */
export type Paths = Record<
  | "to"
  | "stringCatalog"
  | "iosRefusals"
  | "androidResources"
  | "androidRefusals"
  | keyof typeof STORES
  | keyof typeof INFO_PLISTS,
  string
>;

/**
 * A format is written only once a build reads it. The TypeScript goes into `to`; the String Catalog
 * goes where Xcode compiles it, in the iOS boppin app's folder; Android's string resources into the
 * Android boppin app's resource folder; each store's listing into the metadata folder its app's
 * fastlane reads, given under the store's name.
 */
export const BUILDS: Record<string, { write: (texts: readonly Text[], paths: Paths) => Files }> = {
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
 * In a store's folder only the fields' files, not the whole folder: fastlane keeps the listing's
 * images, one version code's change notes and the store's settings there too. In Android's resource
 * folder only `strings.xml`: the app's themes, drawings and other resources live beside it. In an
 * action's folder only `InfoPlist.strings`: its code and Info.plist live beside it.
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
  return [paths.to, paths.stringCatalog, paths.iosRefusals, paths.androidRefusals, ...strings, ...fields, ...plists];
}
