import type { Dirent } from "node:fs";
import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import type { Run } from "../generate.ts";
import type { Paths } from "../src/builds.ts";

export const FIXTURES = new URL("./fixtures/", import.meta.url).pathname;

/** Every file under `to`, by its path from there. */
export async function written(to: string): Promise<Record<string, string>> {
  const paths = (await readdir(to, { recursive: true, withFileTypes: true }))
    .filter((entry: Readonly<Dirent>) => entry.isFile())
    .map((entry: Readonly<Dirent>) => relative(to, join(entry.parentPath, entry.name)));
  return Object.fromEntries(
    await Promise.all(
      paths.toSorted().map(async (file): Promise<[string, string]> => [file, await readFile(join(to, file), "utf8")]),
    ),
  );
}

function pathsIn(root: string): Paths {
  return {
    to: join(root, "generated"),
    stringCatalog: join(root, "Localizable.xcstrings"),
    iosRefusals: join(root, "RefusalTexts.swift"),
    androidResources: join(root, "androidResources"),
    androidRefusals: join(root, "RefusalTexts.kt"),
    appStore: join(root, "appStore"),
    googlePlay: join(root, "googlePlay"),
    iosShareLink: join(root, "iosShareLink"),
    iosOpen: join(root, "iosOpen"),
  };
}

/** Unknown, so a test can hand `generate` a file it must refuse. */
export async function files(en: unknown, de: unknown): Promise<Run> {
  const from = await mkdtemp(join(tmpdir(), "texts-"));
  await writeFile(join(from, "en.json"), JSON.stringify(en));
  await writeFile(join(from, "de.json"), JSON.stringify(de));
  return { from, ...pathsIn(from) };
}

/** Every path in one folder, `root`, so the output reads as one tree beside `expected/`. */
export async function output(): Promise<{ root: string; paths: Paths }> {
  const root = await mkdtemp(join(tmpdir(), "texts-"));
  return { root, paths: pathsIn(root) };
}

function websiteTexts(texts: Readonly<Record<string, string>>) {
  return Object.fromEntries(
    Object.entries(texts).map(([key, text]: readonly [string, string]) => [key, { builds: ["website"], text }]),
  );
}

/** Each text for the website. */
export function pair(en: Readonly<Record<string, string>>, de: Readonly<Record<string, string>>): Promise<Run> {
  return files(websiteTexts(en), websiteTexts(de));
}

/** One text of one key, for the same builds in both languages. */
export function both(key: string, builds: readonly string[], en: string, de = en): Promise<Run> {
  return files({ [key]: { builds, text: en } }, { [key]: { builds, text: de } });
}
