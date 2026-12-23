import type { Dirent } from "node:fs";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { onTestFinished } from "vitest";
import type { Run } from "../generate.ts";
import type { Paths } from "../src/builds.ts";

export const FIXTURES = new URL("./fixtures/", import.meta.url).pathname;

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
    iosOpenMusicApp: join(root, "iosOpenMusicApp"),
    iosSafariExtension: join(root, "iosSafariExtension"),
  };
}

async function temporaryFolder(): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "texts-"));
  onTestFinished(() => rm(folder, { recursive: true, force: true }));
  return folder;
}

export async function files(en: unknown, de: unknown): Promise<Run> {
  const from = await temporaryFolder();
  await writeFile(join(from, "en.json"), JSON.stringify(en));
  await writeFile(join(from, "de.json"), JSON.stringify(de));
  return { from, ...pathsIn(from) };
}

export async function output(): Promise<{ root: string; paths: Paths }> {
  const root = await temporaryFolder();
  return { root, paths: pathsIn(root) };
}

function websiteTexts(texts: Readonly<Record<string, string>>) {
  return Object.fromEntries(
    Object.entries(texts).map(([key, text]: readonly [string, string]) => [key, { builds: ["website"], text }]),
  );
}

export function pair(en: Readonly<Record<string, string>>, de: Readonly<Record<string, string>>): Promise<Run> {
  return files(websiteTexts(en), websiteTexts(de));
}

export function both(key: string, builds: readonly string[], en: string, de = en): Promise<Run> {
  return files({ [key]: { builds, text: en } }, { [key]: { builds, text: de } });
}
