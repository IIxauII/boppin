// usage: node tools/listing/make.ts <out-dir>
// Makes the store listing's images, taken in Chromium: the posters, laid out by poster.ts, into
// <out-dir>/listing/<commit sha>/<store>/<locale>/, and the App Store's header and search results image, laid
// out by creative-assets.ts, into <out-dir>/listing/<commit sha>/app-store-creative-assets/<locale>/. These are
// the same paths as on the screenshots branch, where they go next; from a tree with uncommitted changes, all go
// into <out-dir>/listing/uncommitted/ instead. The Bop page and Song search come from the Screens references that
// ios/references.txt and android/references.txt name.
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Language } from "@boppin/texts/listing";
import { readPng } from "../compare/png.ts";
import { CREATIVE_ASSETS, creativeAssetPage, type Box, type CreativeAsset } from "./creative-assets.ts";
import { IMAGES, posterPage, type App, type Image, type Ingredients, type Size } from "./poster.ts";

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
} as const satisfies Record<string, readonly Size[]>;
export type Store = keyof typeof STORES;

/** The boppin app whose Screens pictures each store's images show. */
export const STORE_APPS = { "app-store": "ios", "google-play": "android" } as const satisfies Record<Store, App>;

/** The listing's locales as fastlane and the screenshots branch name them, and the texts' language for each. */
export const LOCALES = { "en-US": "en", "de-DE": "de" } as const satisfies Record<string, Language>;
export type Locale = keyof typeof LOCALES;

/** A poster is laid out at a third of the size and taken at three times: whole CSS pixels for each of its sizes. */
export const SCALE = 3;
/** The header's 1646 and the search results image's 2560 are not multiples of 3: those two are taken at twice the size. */
export const CREATIVE_ASSET_SCALE = 2;

/**
 * Where the header and the search results image go, beside `app-store/` and not in it: the iOS release hands
 * that folder to fastlane's deliver, which takes every picture in a language's folder for a screenshot and
 * stops at a size no device has.
 */
const CREATIVE_ASSETS_FOLDER = "app-store-creative-assets";

/** What every shot has, whatever it shows. */
interface AnyShot {
  locale: Locale;
  size: Size;
  /** The device pixel ratio the page is taken at. */
  scale: number;
  /** The file's path under `listing/<commit sha>/`. */
  path: string;
}
/** A poster, at `<store>/<locale>/<number>-<width>x<height>.png`. */
interface PosterShot extends AnyShot {
  store: Store;
  image: Image;
}
/** The header or the search results image, at `app-store-creative-assets/<locale>/<name>-<width>x<height>.png`. */
interface CreativeAssetShot extends AnyShot {
  asset: CreativeAsset;
}
export type Shot = PosterShot | CreativeAssetShot;

/** The posters in the order a store shows them, so each file's number is its place; then the App Store's two. */
export function plan(): Shot[] {
  const posters = Object.entries(STORES).flatMap(([store, sizes]) =>
    Object.keys(LOCALES).flatMap((locale) =>
      sizes.flatMap((size) =>
        IMAGES.map(
          (image, index): PosterShot => ({
            store: store as Store,
            locale: locale as Locale,
            image,
            size,
            scale: SCALE,
            path: `${store}/${locale}/${index + 1}-${size.width}x${size.height}.png`,
          }),
        ),
      ),
    ),
  );
  const creativeAssets = Object.keys(LOCALES).flatMap((locale) =>
    Object.entries(CREATIVE_ASSETS).map(
      ([asset, { size }]): CreativeAssetShot => ({
        asset: asset as CreativeAsset,
        locale: locale as Locale,
        size,
        scale: CREATIVE_ASSET_SCALE,
        path: `${CREATIVE_ASSETS_FOLDER}/${locale}/${asset}-${size.width}x${size.height}.png`,
      }),
    ),
  );
  return [...posters, ...creativeAssets];
}

/**
 * Throws unless `png` is an 8-bit RGB PNG of `size`: a store refuses a wrong size at upload, and Apple an image
 * with an alpha channel.
 */
export function checkPng(png: Buffer, size: Size): void {
  if (!png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) || png.toString("latin1", 12, 16) !== "IHDR") throw new Error("not a PNG");
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (width !== size.width || height !== size.height) throw new Error(`${width} x ${height}, not ${size.width} x ${size.height}`);
  const [depth, colour] = [png[24], png[25]];
  if (depth !== 8 || colour !== 2) throw new Error(`bit depth ${depth} and colour type ${colour}, not 8-bit RGB with no alpha`);
}

/**
 * Throws unless everything drawn on `png` lies inside `safe`: outside it a store's crop may cut a part off.
 * The ground is the colour of the top left corner, and the drawing every pixel of another colour.
 */
export function checkDrawnInside(png: Buffer, safe: Box): void {
  const { width, height, rgba } = readPng(png);
  const drawnAt = (at: number) => rgba[at] !== rgba[0] || rgba[at + 1] !== rgba[1] || rgba[at + 2] !== rgba[2];
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!drawnAt((y * width + x) * 4)) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      bottom = y;
    }
  }
  if (right < 0) throw new Error("nothing is drawn on the ground");
  const [safeRight, safeBottom] = [safe.x + safe.width - 1, safe.y + safe.height - 1];
  if (left < safe.x || top < safe.y || right > safeRight || bottom > safeBottom) {
    throw new Error(`drawn on from ${left}, ${top} to ${right}, ${bottom}, outside the safe area from ${safe.x}, ${safe.y} to ${safeRight}, ${safeBottom}`);
  }
}

export function screensPaths(store: Store, references: string, language: Language): { bopPage: string; songSearch: string } {
  const app = STORE_APPS[store];
  const at = (screen: string) => `references/${app}/${references}/${app}-listing-${screen}-${language}-light.png`;
  return { bopPage: at("bop-page"), songSearch: at("song-search") };
}

function dataUrl(type: string, bytes: Buffer): string {
  return `data:${type};base64,${bytes.toString("base64")}`;
}

async function make(out: string): Promise<void> {
  const root = fileURLToPath(new URL("../..", import.meta.url));
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, maxBuffer: 64 * 1024 * 1024 });
  const commit = git("rev-parse", "HEAD").toString().trim();
  // Under a commit's name, a set from uncommitted work would show what that commit never held, and the
  // screenshots branch keeps a folder for good. The out-dir's own files are left out: it is no part of
  // the commit, and the docs put it in the tree.
  const inTree = relative(root, out);
  const exclude = inTree === "" || inTree.startsWith("..") || isAbsolute(inTree) ? [] : [`:(exclude)${inTree}`];
  const uncommitted = git("status", "--porcelain", "--", ".", ...exclude).length > 0;
  if (uncommitted) console.warn("The working tree has changes: the set goes in listing/uncommitted/, to look at, not to push. Commit, then make it again.");
  const folder = uncommitted ? "uncommitted" : commit;
  git("fetch", "--no-recurse-submodules", "origin", "screenshots:refs/remotes/origin/screenshots");
  const font = await readFile(fileURLToPath(import.meta.resolve("@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2")));
  const shared = { favicon: await readFile(join(root, "website/public/favicon.svg"), "utf8"), font: dataUrl("font/woff2", font) };
  const picture = (path: string) => dataUrl("image/png", git("show", `origin/screenshots:${path}`));
  const ingredients = {} as Record<Store, Record<Language, Ingredients>>;
  for (const store of Object.keys(STORES) as Store[]) {
    const app = STORE_APPS[store];
    const references = (await readFile(join(root, app, "references.txt"), "utf8")).trim();
    ingredients[store] = {} as Record<Language, Ingredients>;
    for (const language of Object.values(LOCALES)) {
      const paths = screensPaths(store, references, language);
      ingredients[store][language] = { ...shared, app, bopPage: picture(paths.bopPage), songSearch: picture(paths.songSearch) };
    }
  }

  // Loaded here, not at the top, so the tests import this file without a browser.
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    for (const shot of plan()) {
      const language = LOCALES[shot.locale];
      const html =
        "asset" in shot
          ? creativeAssetPage({ asset: shot.asset, scale: shot.scale, language, ingredients: shared })
          : posterPage({ image: shot.image, size: shot.size, scale: shot.scale, language, ingredients: ingredients[shot.store][language] });
      const page = await browser.newPage({ viewport: { width: shot.size.width / shot.scale, height: shot.size.height / shot.scale }, deviceScaleFactor: shot.scale });
      await page.setContent(html);
      // A string, not a function: the folder's types are Node's, with no DOM.
      await page.evaluate("document.fonts.ready.then(() => true)");
      const png = await page.screenshot({ type: "png" });
      await page.close();
      try {
        checkPng(png, shot.size);
        if ("asset" in shot) checkDrawnInside(png, CREATIVE_ASSETS[shot.asset].safe);
      } catch (error) {
        throw new Error(`${shot.path}: ${error instanceof Error ? error.message : error}`, { cause: error });
      }
      const file = join(out, "listing", folder, shot.path);
      await mkdir(join(file, ".."), { recursive: true });
      await writeFile(file, png);
      console.log(`Wrote ${file}`);
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (out === undefined) {
    console.error("usage: node tools/listing/make.ts <out-dir>");
    process.exitCode = 2;
  } else {
    await make(resolve(out));
  }
}
