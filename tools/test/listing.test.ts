import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TEXTS, type Language } from "@boppin/texts/listing";
import { describe, expect, it } from "vitest";
import { recordShapes } from "../icons.ts";
import { checkPng, plan, SCALE, screensPaths } from "../listing/make.ts";
import { IMAGES, posterPage, type Image } from "../listing/poster.ts";

const FAVICON = readFileSync(fileURLToPath(new URL("../../website/public/favicon.svg", import.meta.url)), "utf8");
const INGREDIENTS = { bopPage: "data:image/png;base64,BOP", songSearch: "data:image/png;base64,SEARCH", favicon: FAVICON, font: "data:font/woff2;base64,FONT" };

function page(image: Image, language: Language = "en"): string {
  return posterPage({ image, size: { width: 1320, height: 2868 }, scale: SCALE, language, ingredients: INGREDIENTS });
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
  it("is 16 images for the App Store: four in each of two languages, at Apple's two iPhone sizes", () => {
    expect(plan().map((shot) => shot.path)).toEqual(
      ["en-US", "de-DE"].flatMap((locale) => ["1320x2868", "1206x2622"].flatMap((size) => [1, 2, 3, 4].map((number) => `app-store/${locale}/${number}-${size}.png`))),
    );
  });

  it("lays each size out in whole CSS pixels, so Chromium's screenshot is exactly that size", () => {
    for (const { size } of plan()) expect([size.width % SCALE, size.height % SCALE]).toEqual([0, 0]);
  });

  it("takes the boppin app's screens from the iOS Screens references, as the Screens run names them", () => {
    expect(screensPaths("4b05dbed", "de")).toEqual({
      bopPage: "references/ios/4b05dbed/ios-listing-bop-page-de-light.png",
      songSearch: "references/ios/4b05dbed/ios-listing-song-search-de-light.png",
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

  it("draws the record from the favicon without its ground, and refuses a favicon it can't read", () => {
    // The chat's image has the record and no other drawing of the favicon.
    expect(page("send")).toContain('<svg class="record"');
    expect(page("send")).not.toContain("<rect");
    expect(() => recordShapes(FAVICON.replace(/<rect[^>]*\/>/, ""))).toThrow("one <rect>");
  });
});

describe("checking a taken image", () => {
  it("passes an 8-bit RGB PNG of the size asked for", () => {
    expect(() => checkPng(pngStart(1320, 2868, 2), { width: 1320, height: 2868 })).not.toThrow();
  });

  it("refuses another size, an alpha channel, or a file that isn't a PNG", () => {
    expect(() => checkPng(pngStart(1206, 2622, 2), { width: 1320, height: 2868 })).toThrow("1206 x 2622, not 1320 x 2868");
    expect(() => checkPng(pngStart(1320, 2868, 6), { width: 1320, height: 2868 })).toThrow("colour type 6");
    expect(() => checkPng(Buffer.from("not a picture at all, but long enough"), { width: 1320, height: 2868 })).toThrow("not a PNG");
  });
});
