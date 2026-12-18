// Turns en.json and de.json into each build's texts. It and src/ import Node's own modules only, so the iOS Build
// workflow runs it with no install.
//
//   node generate.ts            write generated/, the iOS String Catalog, the iOS actions' InfoPlist.strings, Android's string resources, each app's table of refusals and both stores' fastlane/metadata/
//   node generate.ts --check    write them, and fail if that changed a file

import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { BUILDS, owned, type Paths } from "./src/builds.ts";
import { read } from "./src/read.ts";

/** The folder of en.json and de.json, and where what they say is written. */
export type Run = Paths & { readonly from: string };

/**
 * Writes the files of each build a text names into `paths`: `to`, `stringCatalog`, `iosRefusals`,
 * `androidResources`, `androidRefusals`, `appStore`, `googlePlay` and each action's folder, as `iosShareLink` and
 * `iosOpen`. `to`, the String Catalog and the refusal tables are the script's alone, and so are each language's `strings.xml`, each store
 * field's file and each action's `InfoPlist.strings`: any other file of theirs is removed, so is the
 * file of a build no text names. Returns the paths it changed, added or
 * removed.
 */
export async function generate({ from, ...paths }: Run): Promise<{ changed: string[] }> {
  const texts = await read(from);
  const files = new Map<string, string>();
  for (const [build, { write }] of Object.entries(BUILDS)) {
    const named = texts.filter((text) => text.builds.includes(build));
    if (named.length > 0) for (const [path, content] of Object.entries(write(named, paths))) files.set(path, content);
  }
  const changed: string[] = [];
  for (const path of await filesIn(owned(paths))) {
    if (files.has(path)) continue;
    await rm(path);
    changed.push(path);
  }
  for (const [path, content] of files) {
    const old = await readFile(path, "utf8").catch(() => null);
    if (old === content) continue;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content);
    changed.push(path);
  }
  return { changed };
}

/** Every file at or under the paths, once each. */
async function filesIn(paths: readonly string[]): Promise<Set<string>> {
  const files = new Set<string>();
  for (const path of paths) {
    const stats = await stat(path).catch(() => null);
    if (stats?.isFile() === true) files.add(path);
    if (stats?.isDirectory() !== true) continue;
    for (const entry of await readdir(path, { recursive: true, withFileTypes: true }))
      if (entry.isFile()) files.add(join(entry.parentPath, entry.name));
  }
  return files;
}

if (process.argv[1] === import.meta.filename) {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const root = join(here, "../..");
  try {
    const { changed } = await generate({
      from: here,
      to: join(here, "generated"),
      // BoppinKit's, not the app's: the Share entry reads the same texts, and BoppinKit's tests can.
      stringCatalog: join(root, "ios/BoppinKit/Sources/BoppinKit/Localizable.xcstrings"),
      iosRefusals: join(root, "ios/BoppinKit/Sources/BoppinKit/RefusalTexts.swift"),
      androidResources: join(root, "android/app/src/main/res"),
      androidRefusals: join(root, "android/app/src/main/kotlin/de/boppin/RefusalTexts.kt"),
      // Where deliver and supply look by default, run from the app's folder.
      appStore: join(root, "ios/fastlane/metadata"),
      googlePlay: join(root, "android/fastlane/metadata/android"),
      iosShareLink: join(root, "ios/ShareLink"),
      iosOpen: join(root, "ios/Open"),
    });
    if (process.argv.includes("--check") && changed.length > 0) {
      const files = changed.map((path) => relative(root, path)).join(", ");
      console.error(
        `The written texts didn't match en.json and de.json: ${files}. They are rewritten now: commit them.`,
      );
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
