// This file and src/ import Node's own modules only: the iOS Build workflow runs them with no install.

import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { BUILDS, owned, type Paths } from "./src/builds.ts";
import { read } from "./src/read.ts";

export type Run = Paths & { readonly from: string };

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
      // In BoppinKit, not the app, so the Share entry and BoppinKit's tests can read the texts too.
      stringCatalog: join(root, "ios/BoppinKit/Sources/BoppinKit/Localizable.xcstrings"),
      iosRefusals: join(root, "ios/BoppinKit/Sources/BoppinKit/RefusalTexts.swift"),
      androidResources: join(root, "android/app/src/main/res"),
      androidRefusals: join(root, "android/app/src/main/kotlin/de/boppin/RefusalTexts.kt"),
      // deliver and supply look here by default when run from the app's folder.
      appStore: join(root, "ios/fastlane/metadata"),
      googlePlay: join(root, "android/fastlane/metadata/android"),
      iosShareLink: join(root, "ios/ShareLink"),
      iosOpen: join(root, "ios/Open"),
      iosOpenMusicApp: join(root, "ios/OpenMusicApp"),
      iosSafariExtension: join(root, "ios/SafariExtension"),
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
