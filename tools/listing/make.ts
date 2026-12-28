import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Language } from "@boppin/texts/listing";
import type { Browser } from "playwright";
import { IMAGES, posterPage, type App, type Ingredients, type Size } from "./poster.ts";

const STORE_NAMES = ["app-store", "google-play"] as const;
export type Store = (typeof STORE_NAMES)[number];

/** Apple takes the 6.9" and the 6.3" iPhone's sizes, Play one phone size at 9:16. */
export const STORES = {
  "app-store": [
    { width: 1320, height: 2868 },
    { width: 1206, height: 2622 },
  ],
  "google-play": [{ width: 1080, height: 1920 }],
} as const satisfies Record<Store, readonly Size[]>;

export const STORE_APPS = { "app-store": "ios", "google-play": "android" } as const satisfies Record<Store, App>;

const LOCALE_NAMES = ["en-US", "de-DE"] as const;
export type Locale = (typeof LOCALE_NAMES)[number];

export const LOCALES = { "en-US": "en", "de-DE": "de" } as const satisfies Record<Locale, Language>;

/** Every store size divides by 3, so each page is laid out in whole CSS pixels. */
export const SCALE = 3;

export interface Shot {
  readonly store: Store;
  readonly locale: Locale;
  readonly image: (typeof IMAGES)[number];
  readonly size: Size;
  readonly path: string;
}

export function plan(): Shot[] {
  return STORE_NAMES.flatMap((store) =>
    LOCALE_NAMES.flatMap((locale) =>
      STORES[store].flatMap((size) =>
        IMAGES.map((image, index) => ({
          store,
          locale,
          image,
          size,
          path: `${store}/${locale}/${index + 1}-${size.width}x${size.height}.png`,
        })),
      ),
    ),
  );
}

/** A store refuses a wrong size at upload, and Apple an image with an alpha channel. */
export function checkPng(png: Buffer, size: Size): void {
  if (
    !png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    png.toString("latin1", 12, 16) !== "IHDR"
  )
    throw new Error("not a PNG");
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (width !== size.width || height !== size.height)
    throw new Error(`${width} x ${height}, not ${size.width} x ${size.height}`);
  const [depth, colour] = [png[24], png[25]];
  if (depth !== 8 || colour !== 2)
    throw new Error(`bit depth ${depth} and colour type ${colour}, not 8-bit RGB with no alpha`);
}

const REFERENCES_SHA = /^[0-9a-f]{40}$/u;

export function screensPaths(
  store: Store,
  references: string,
  language: Language,
): { bopPage: string; songSearch: string } {
  const app = STORE_APPS[store];
  if (!REFERENCES_SHA.test(references))
    throw new Error(`${app}/references.txt must hold a 40-character commit SHA, not ${JSON.stringify(references)}`);
  const at = (screen: string) => `references/${app}/${references}/${app}-listing-${screen}-${language}-light.png`;
  return { bopPage: at("bop-page"), songSearch: at("song-search") };
}

function dataUrl(type: string, bytes: Buffer): string {
  return `data:${type};base64,${bytes.toString("base64")}`;
}

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

function git(...args: readonly string[]): Buffer {
  return execFileSync("git", args, { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
}

function setFolder(out: string): string {
  const commit = git("rev-parse", "HEAD").toString().trim();
  // The out-dir may lie in the tree, where its own files would count as uncommitted changes.
  const inTree = relative(ROOT, out);
  const exclude = inTree === "" || inTree.startsWith("..") || isAbsolute(inTree) ? [] : [`:(exclude)${inTree}`];
  // The screenshots branch keeps a commit's folder for good, so it must not show what that commit never held.
  if (git("status", "--porcelain", "--", ".", ...exclude).length === 0) return commit;
  console.warn(
    "The working tree has changes: the set goes in listing/uncommitted/, to look at, not to push. Commit, then make it again.",
  );
  return "uncommitted";
}

async function ingredientsByStore(): Promise<Record<Store, Record<Language, Ingredients>>> {
  git("fetch", "--no-recurse-submodules", "origin", "screenshots:refs/remotes/origin/screenshots");
  const font = await readFile(
    fileURLToPath(import.meta.resolve("@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2")),
  );
  const shared = {
    favicon: await readFile(join(ROOT, "website/public/favicon.svg"), "utf8"),
    font: dataUrl("font/woff2", font),
  };
  const picture = (path: string) => dataUrl("image/png", git("show", `origin/screenshots:${path}`));
  const ofStore = async (store: Store): Promise<Record<Language, Ingredients>> => {
    const app = STORE_APPS[store];
    const references = (await readFile(join(ROOT, app, "references.txt"), "utf8")).trim();
    const inLanguage = (language: Language): Ingredients => {
      const paths = screensPaths(store, references, language);
      return { ...shared, app, bopPage: picture(paths.bopPage), songSearch: picture(paths.songSearch) };
    };
    return { en: inLanguage("en"), de: inLanguage("de") };
  };
  return { "app-store": await ofStore("app-store"), "google-play": await ofStore("google-play") };
}

async function take(browser: Browser, shot: Shot, ingredients: Ingredients): Promise<Buffer> {
  const page = await browser.newPage({
    viewport: { width: shot.size.width / SCALE, height: shot.size.height / SCALE },
    deviceScaleFactor: SCALE,
  });
  await page.setContent(
    posterPage({ image: shot.image, size: shot.size, scale: SCALE, language: LOCALES[shot.locale], ingredients }),
  );
  // A string, not a function: the folder's types are Node's, with no DOM.
  await page.evaluate("document.fonts.ready.then(() => true)");
  const png = await page.screenshot({ type: "png" });
  await page.close();
  try {
    checkPng(png, shot.size);
  } catch (error) {
    throw new Error(`${shot.path}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  return png;
}

async function make(out: string): Promise<void> {
  const folder = setFolder(out);
  const ingredients = await ingredientsByStore();
  // Loaded here, not at the top, so the tests import this file without Playwright.
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    for (const shot of plan()) {
      const png = await take(browser, shot, ingredients[shot.store][LOCALES[shot.locale]]);
      const file = join(out, "listing", folder, shot.path);
      await mkdir(join(file, ".."), { recursive: true });
      await writeFile(file, png);
      console.log(`Wrote ${file}`);
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] === import.meta.filename) {
  const out = process.argv[2];
  if (out === undefined) {
    console.error("usage: node tools/listing/make.ts <out-dir>");
    process.exitCode = 2;
  } else {
    await make(resolve(out));
  }
}
