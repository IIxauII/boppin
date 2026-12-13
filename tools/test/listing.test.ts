import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TEXTS, type Language } from "@boppin/texts/listing";
import { describe, expect, it } from "vitest";
import { recordShapes } from "../icons.ts";
import { writePng } from "../compare/png.ts";
import { creativeAssetPage, type Box, type CreativeAsset } from "../listing/creative-assets.ts";
import { checkDrawnInside, checkPng, CREATIVE_ASSET_SCALE, plan, SCALE, screensPaths } from "../listing/make.ts";
import { IMAGES, posterPage, type Image } from "../listing/poster.ts";

const FAVICON = readFileSync(fileURLToPath(new URL("../../website/public/favicon.svg", import.meta.url)), "utf8");
const INGREDIENTS = { app: "ios" as const, bopPage: "data:image/png;base64,BOP", songSearch: "data:image/png;base64,SEARCH", favicon: FAVICON, font: "data:font/woff2;base64,FONT" };

function page(image: Image, language: Language = "en", size = { width: 1320, height: 2868 }): string {
  return posterPage({ image, size, scale: SCALE, language, ingredients: INGREDIENTS });
}

/** The window's width and height, and how much the screen in it is shrunk, from a page's HTML. */
function windowOf(html: string): { width: number; height: number; scale: number } {
  const [, width, height] = /class="window" style="[^"]*width:([\d.]+)px;height:([\d.]+)px/.exec(html)!;
  const [, scale] = /\.screen\{[^}]*scale\(([\d.]+)\)/.exec(html)!;
  return { width: Number(width), height: Number(height), scale: Number(scale) };
}

function creativeAsset(asset: CreativeAsset, language: Language = "en"): string {
  return creativeAssetPage({ asset, scale: CREATIVE_ASSET_SCALE, language, ingredients: INGREDIENTS });
}

/** What a page says: its body without the tags. */
function wordsOf(html: string): string {
  return html
    .split("<body>")[1]!
    .replace(/<[^>]*>/g, "")
    .trim();
}

/** Apple's Art Safe Areas, copied from its specifications page: the tests' own, not the tool's. */
const SAFE = { header: { x: 1097, y: 493, width: 1646, height: 661 }, "search-results": { x: 836, y: 765, width: 2168, height: 1030 } };

/** The box a creative asset's page centres its record and words in, how far across the record is, and what the box holds. */
function artOf(html: string): { box: Box; recordAcross: number; content: string } {
  const [, x, y, width, height] = /class="art" style="left:([\d.]+)px;top:([\d.]+)px;width:([\d.]+)px;height:([\d.]+)px"/.exec(html)!.map(Number) as [number, number, number, number, number];
  // The record is 52 across in the favicon's box of 64.
  const drawn = Number(/class="record" width="([\d.]+)"/.exec(html)![1]);
  return { box: { x, y, width, height }, recordAcross: (drawn * 52) / 64, content: html.split('<div class="art"')[1]! };
}

function within(inner: Box, outer: Box): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;
}

/** A white picture, 12 x 8, with a dark pixel at each of `dark`. */
function drawing(...dark: [x: number, y: number][]): Buffer {
  const rgba = new Uint8Array(12 * 8 * 4).fill(255);
  for (const [x, y] of dark) rgba.set([11, 11, 11], (y * 12 + x) * 4);
  return Buffer.from(writePng({ width: 12, height: 8, rgba }));
}

/** A PNG's signature and IHDR chunk, which is all `checkPng` reads. */
function pngStart(width: number, height: number, colourType: number): Buffer {
  const header = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(header, 0);
  header.writeUInt32BE(13, 8);
  header.write("IHDR", 12, "latin1");
  header.writeUInt32BE(width, 16);
  header.writeUInt32BE(height, 20);
  header.set([8, colourType, 0, 0, 0], 24);
  return header;
}

describe("the listing images' set", () => {
  it("is 28 images: four posters in each of two languages, at Apple's two iPhone sizes and Play's one, then the App Store's header and search results image in each language", () => {
    const store = (name: string, sizes: string[]) =>
      ["en-US", "de-DE"].flatMap((locale) => sizes.flatMap((size) => [1, 2, 3, 4].map((number) => `${name}/${locale}/${number}-${size}.png`)));
    expect(plan().map((shot) => shot.path)).toEqual([
      ...store("app-store", ["1320x2868", "1206x2622"]),
      ...store("google-play", ["1080x1920"]),
      "app-store-creative-assets/en-US/header-3840x1646.png",
      "app-store-creative-assets/en-US/search-results-3840x2560.png",
      "app-store-creative-assets/de-DE/header-3840x1646.png",
      "app-store-creative-assets/de-DE/search-results-3840x2560.png",
    ]);
  });

  it("lays each size out in whole CSS pixels, so Chromium's screenshot is exactly that size", () => {
    for (const { size, scale } of plan()) expect([size.width % scale, size.height % scale]).toEqual([0, 0]);
  });

  it("takes the boppin app's screens from the store's app's Screens references, as the Screens run names them", () => {
    expect(screensPaths("app-store", "4b05dbed", "de")).toEqual({
      bopPage: "references/ios/4b05dbed/ios-listing-bop-page-de-light.png",
      songSearch: "references/ios/4b05dbed/ios-listing-song-search-de-light.png",
    });
    expect(screensPaths("google-play", "81276259", "en")).toEqual({
      bopPage: "references/android/81276259/android-listing-bop-page-en-light.png",
      songSearch: "references/android/81276259/android-listing-song-search-en-light.png",
    });
  });
});

describe("a listing image's page", () => {
  it("has the headline from the texts files, in English and in German", () => {
    const headlines = { share: "listingShareHeadline", send: "listingSendHeadline", pick: "listingPickHeadline", search: "listingSearchHeadline" } as const;
    for (const language of ["en", "de"] as const) {
      for (const image of IMAGES) expect(page(image, language)).toContain(`<div class="headline">${TEXTS[language][headlines[image]]}</div>`);
    }
    expect(page("pick", "de")).toContain(">Auswählen.<");
  });

  it("shows the friend's reply in the chat, in the image's language", () => {
    expect(page("send", "en")).toContain(">that's a bop!<");
    expect(page("send", "de")).toContain(">richtiger Bop!<");
    expect(page("send")).toContain("boppin.de");
  });

  it("shows the Bop page and Song search as the Screens run took them, and draws the share sheet and the chat", () => {
    const pictures = (image: Image) => [INGREDIENTS.bopPage, INGREDIENTS.songSearch].filter((picture) => page(image).includes(picture));
    expect(IMAGES.map(pictures)).toEqual([[], [], [INGREDIENTS.bopPage], [INGREDIENTS.songSearch]]);
  });

  it("names boppin alone in the share sheet", () => {
    const sheet = page("share").split('<div class="sheet">')[1]!;
    expect(sheet.match(/<\/span>([^<]+)<\/div>/g)).toEqual(["</span>boppin</div>"]);
  });

  it("runs one record across the first three images, and leaves the fourth without it", () => {
    expect(IMAGES.map((image) => page(image).includes('class="record"'))).toEqual([true, true, true, false]);
    const lefts = IMAGES.slice(0, 3).map((image) => Number(/class="record"[^>]*left:(-?[\d.]+)px/.exec(page(image))![1]));
    // Each a poster's width and the store's gap further left: one record, laid across the strip.
    expect([lefts[0]! - lefts[1]!, lefts[1]! - lefts[2]!]).toEqual([342, 342]);
  });

  it("keeps Apple's window at both of Apple's sizes, and shrinks it whole on Play's shorter poster", () => {
    for (const size of [{ width: 1320, height: 2868 }, { width: 1206, height: 2622 }]) expect(windowOf(page("pick", "en", size))).toEqual({ width: 238, height: 410, scale: 0.72 });
    // Play's poster is 586.7 high, 130.3 short of Apple's: half of that comes off the window.
    const play = windowOf(page("pick", "en", { width: 1080, height: 1920 }));
    expect(play.width).toBe(200);
    expect(play.height).toBeCloseTo(344.83, 2);
    // So the window still shows the 569 of a screen's 717 that Apple's does.
    expect(play.height / play.scale).toBeCloseTo(410 / 0.72, 6);
  });

  it("draws the share sheet and the chat as tall as a phone's screen on Play's poster too", () => {
    for (const image of ["share", "send"] as const) expect(page(image, "en", { width: 1080, height: 1920 })).toMatch(/class="screen drawn[^"]*" style="height:717px"/);
  });

  it("draws the record from the favicon without its ground, and refuses a favicon it can't read", () => {
    // The chat's image has the record and no other drawing of the favicon.
    expect(page("send")).toContain('<svg class="record"');
    expect(page("send")).not.toContain("<rect");
    expect(() => recordShapes(FAVICON.replace(/<rect[^>]*\/>/, ""))).toThrow("one <rect>");
  });
});

describe("the App Store's header", () => {
  it("shows the record alone on its ground: no word, no picture, the same in both languages", () => {
    for (const language of ["en", "de"] as const) {
      const html = creativeAsset("header", language);
      expect(html).toContain('<svg class="record"');
      expect(wordsOf(html)).toBe("");
      expect(html).not.toContain("<img");
    }
  });

  it("keeps the record in a box inside the 1646 x 661 that Apple keeps in view", () => {
    const { box, recordAcross } = artOf(creativeAsset("header"));
    expect(within(box, SAFE.header)).toBe(true);
    expect(recordAcross).toBeLessThanOrEqual(box.height);
  });
});

describe("the App Store's search results image", () => {
  it("says the share headline under the record, in English and in German, and shows no picture", () => {
    for (const language of ["en", "de"] as const) {
      const html = creativeAsset("search-results", language);
      expect(wordsOf(html)).toBe(TEXTS[language].listingShareHeadline);
      expect(html).toContain('<svg class="record"');
      expect(html).not.toContain("<img");
    }
    expect(wordsOf(creativeAsset("search-results", "de"))).toBe("Teilen.");
  });

  it("keeps the record and the headline in a box inside the 2168 x 1030 that Apple keeps in view", () => {
    const { box, recordAcross, content } = artOf(creativeAsset("search-results"));
    expect(within(box, SAFE["search-results"])).toBe(true);
    expect(recordAcross).toBeLessThan(box.height);
    expect(content).toContain('<svg class="record"');
    expect(content).toContain('<div class="headline">Share a bop.</div>');
  });

  it("sets the headline on one line: a wrapped one's box is wider than its words, and the two sat off centre", () => {
    expect(creativeAsset("search-results")).toMatch(/\.headline\{[^}]*white-space:nowrap/);
  });
});

describe("checking a taken image", () => {
  const safe = { x: 4, y: 2, width: 5, height: 3 };

  it("passes a picture whose drawing lies inside the safe area, up to its edges", () => {
    expect(() => checkDrawnInside(drawing([4, 2], [8, 4]), safe)).not.toThrow();
  });

  it("refuses a picture drawn on outside the safe area, saying how far the drawing reaches", () => {
    expect(() => checkDrawnInside(drawing([5, 3], [9, 4]), safe)).toThrow("drawn on from 5, 3 to 9, 4, outside the safe area from 4, 2 to 8, 4");
    expect(() => checkDrawnInside(drawing([5, 1]), safe)).toThrow("outside the safe area");
  });

  it("refuses a picture with nothing drawn on its ground", () => {
    expect(() => checkDrawnInside(drawing(), safe)).toThrow("nothing is drawn");
  });

  it("passes an 8-bit RGB PNG of the size asked for", () => {
    expect(() => checkPng(pngStart(1320, 2868, 2), { width: 1320, height: 2868 })).not.toThrow();
  });

  it("refuses another size, an alpha channel, or a file that isn't a PNG", () => {
    expect(() => checkPng(pngStart(1206, 2622, 2), { width: 1320, height: 2868 })).toThrow("1206 x 2622, not 1320 x 2868");
    expect(() => checkPng(pngStart(1320, 2868, 6), { width: 1320, height: 2868 })).toThrow("colour type 6");
    expect(() => checkPng(Buffer.from("not a picture at all, but long enough"), { width: 1320, height: 2868 })).toThrow("not a PNG");
  });
});
