// usage: node tools/listing/make.ts <out-dir>
// Makes the store listing's images, laid out by poster.ts and taken in Chromium, into
// <out-dir>/listing/<commit sha>/<store>/<locale>/: the same paths as on the screenshots branch, where they go
// next; from a tree with uncommitted changes, into <out-dir>/listing/uncommitted/ instead. The Bop page and Song
// search come from the Screens references that ios/references.txt and android/references.txt name.
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Language } from "@boppin/texts/listing";
import type { Browser } from "playwright";
import { IMAGES, posterPage, type App, type Ingredients, type Size } from "./poster.ts";

const STORE_NAMES = ["app-store", "google-play"] as const;
export type Store = (typeof STORE_NAMES)[number];

/**
 * Each store's sizes, largest first. Apple takes the 6.9" and the 6.3" iPhone (1320 x 2868 and 1206 x 2622), Play
 * one phone size at 9:16.
 */
export const STORES = {
  "app-store": [
    { width: 1320, height: 2868 },
    { width: 1206, height: 2622 },
  ],
  "google-play": [{ width: 1080, height: 1920 }],
} as const satisfies Record<Store, readonly Size[]>;

/** The boppin app whose Screens pictures each store's images show. */
export const STORE_APPS = { "app-store": "ios", "google-play": "android" } as const satisfies Record<Store, App>;

/** The listing's locales as fastlane and the screenshots branch name them. */
const LOCALE_NAMES = ["en-US", "de-DE"] as const;
export type Locale = (typeof LOCALE_NAMES)[number];

/** The texts' language for each locale. */
export const LOCALES = { "en-US": "en", "de-DE": "de" } as const satisfies Record<Locale, Language>;

/** A page laid out at a third of the size and taken at three times: whole CSS pixels for each of the sizes. */
export const SCALE = 3;

export interface Shot {
  readonly store: Store;
  readonly locale: Locale;
  readonly image: (typeof IMAGES)[number];
  readonly size: Size;
  /** The file's path under `listing/<commit sha>/`: `<store>/<locale>/<number>-<width>x<height>.png`. */
  readonly path: string;
}

/** In the order a store shows them, so each file's number is its place. */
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

/**
 * Throws unless `png` is an 8-bit RGB PNG of `size`: a store refuses a wrong size at upload, and Apple an image
 * with an alpha channel.
 */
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

export function screensPaths(
  store: Store,
  references: string,
  language: Language,
): { bopPage: string; songSearch: string } {
  const app = STORE_APPS[store];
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

/** The set's folder in listing/: the commit's sha, or `uncommitted` for a tree with changes. */
function setFolder(out: string): string {
  const commit = git("rev-parse", "HEAD").toString().trim();
  // Under a commit's name, a set from uncommitted work would show what that commit never held, and the
  // screenshots branch keeps a folder for good. The out-dir's own files are left out: it is no part of
  // the commit, and the docs put it in the tree.
  const inTree = relative(ROOT, out);
  const exclude = inTree === "" || inTree.startsWith("..") || isAbsolute(inTree) ? [] : [`:(exclude)${inTree}`];
  if (git("status", "--porcelain", "--", ".", ...exclude).length === 0) return commit;
  console.warn(
    "The working tree has changes: the set goes in listing/uncommitted/, to look at, not to push. Commit, then make it again.",
  );
  return "uncommitted";
}

/** What the pages are laid out from, the Screens pictures taken from the screenshots branch as it is now. */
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
  // Loaded here, not at the top, so the tests import this file without a browser.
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
