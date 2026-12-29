import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TEXTS, type Language } from "@boppin/texts/listing";
import { describe, expect, it } from "vitest";
import { recordShapes } from "../icons.ts";
import { checkPng, plan, SCALE, screensPaths } from "../listing/make.ts";
import { IMAGES, posterPage, type Image, type Size } from "../listing/poster.ts";

const FAVICON = readFileSync(fileURLToPath(new URL("../../website/public/favicon.svg", import.meta.url)), "utf8");
const INGREDIENTS = {
  app: "ios" as const,
  bopPage: "data:image/png;base64,BOP",
  songSearch: "data:image/png;base64,SEARCH",
  favicon: FAVICON,
  font: "data:font/woff2;base64,FONT",
};

const LARGEST_IPHONE = { width: 1320, height: 2868 };

function page(image: Image, language: Language = "en", size: Size = LARGEST_IPHONE): string {
  return posterPage({ image, size, scale: SCALE, language, ingredients: INGREDIENTS });
}

function windowOf(html: string): { width: number; height: number; scale: number } {
  const [, width, height] = /class="window" style="[^"]*width:([\d.]+)px;height:([\d.]+)px/u.exec(html)!;
  const [, scale] = /\.screen\{[^}]*scale\(([\d.]+)\)/u.exec(html)!;
  return { width: Number(width), height: Number(height), scale: Number(scale) };
}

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

const imagePaths = (name: string, sizes: readonly string[]) =>
  ["en-US", "de-DE"].flatMap((locale) =>
    sizes.flatMap((size) => [1, 2, 3, 4].map((number) => `${name}/${locale}/${number}-${size}.png`)),
  );

describe("the listing images' set", () => {
  it("is 24 images: four in each of two languages, at Apple's two iPhone sizes and Play's one", () => {
    expect(plan().map((shot) => shot.path)).toEqual([
      ...imagePaths("app-store", ["1320x2868", "1206x2622"]),
      ...imagePaths("google-play", ["1080x1920"]),
    ]);
  });

  it("lays each size out in whole CSS pixels, so Chromium's screenshot is exactly that size", () => {
    for (const { size } of plan()) expect([size.width % SCALE, size.height % SCALE]).toEqual([0, 0]);
  });

  it("takes the boppin app's screens from the store's app's Screens references, as the Screens run names them", () => {
    const iosSha = "4b05dbed00000000000000000000000000000000";
    const androidSha = "8127625900000000000000000000000000000000";
    expect(screensPaths("app-store", iosSha, "de")).toEqual({
      bopPage: `references/ios/${iosSha}/ios-listing-bop-page-de-light.png`,
      songSearch: `references/ios/${iosSha}/ios-listing-song-search-de-light.png`,
    });
    expect(screensPaths("google-play", androidSha, "en")).toEqual({
      bopPage: `references/android/${androidSha}/android-listing-bop-page-en-light.png`,
      songSearch: `references/android/${androidSha}/android-listing-song-search-en-light.png`,
    });
  });

  it.each([
    "",
    "4b05dbed",
    "4B05DBED00000000000000000000000000000000",
    "../main",
    "4b05dbed0000000000000000000000000000000g",
  ])("refuses a references value that is not a 40-character commit SHA: %j", (bad) => {
    expect(() => screensPaths("app-store", bad, "en")).toThrow(/40-character commit SHA/u);
  });
});

describe("a listing image's words", () => {
  it("has the headline from the texts files, in English and in German", () => {
    const headlines = {
      share: "listingShareHeadline",
      send: "listingSendHeadline",
      pick: "listingPickHeadline",
      search: "listingSearchHeadline",
    } as const;
    for (const language of ["en", "de"] as const) {
      for (const image of IMAGES)
        expect(page(image, language)).toContain(`<div class="headline">${TEXTS[language][headlines[image]]}</div>`);
    }
    expect(page("pick", "de")).toContain(">Auswählen.<");
  });

  it("shows the friend's reply in the chat, in the image's language", () => {
    expect(page("send", "en")).toContain(">that's a bop!<");
    expect(page("send", "de")).toContain(">richtiger Bop!<");
    expect(page("send")).toContain("boppin.de");
  });

  it("names boppin alone in the share sheet", () => {
    const sheet = page("share").split('<div class="sheet">')[1]!;
    expect(sheet.match(/<\/span>([^<]+)<\/div>/gu)).toEqual(["</span>boppin</div>"]);
  });
});

describe("a listing image's pictures", () => {
  it("shows the Bop page and Song search as the Screens run took them, and draws the share sheet and the chat", () => {
    const pictures = (image: Image) =>
      [INGREDIENTS.bopPage, INGREDIENTS.songSearch].filter((picture) => page(image).includes(picture));
    expect(IMAGES.map((image) => pictures(image))).toEqual([[], [], [INGREDIENTS.bopPage], [INGREDIENTS.songSearch]]);
  });

  it("runs one record across the first three images, and leaves the fourth without it", () => {
    expect(IMAGES.map((image) => page(image).includes('class="record"'))).toEqual([true, true, true, false]);
    const lefts = IMAGES.slice(0, 3).map((image) =>
      Number(/class="record"[^>]*left:(-?[\d.]+)px/u.exec(page(image))![1]),
    );
    // A poster's width and the store's gap.
    expect([lefts[0]! - lefts[1]!, lefts[1]! - lefts[2]!]).toEqual([342, 342]);
  });

  it("draws the record from the favicon without its ground, and refuses a favicon it can't read", () => {
    // The chat's image has the record and no other drawing of the favicon.
    expect(page("send")).toContain('<svg class="record"');
    expect(page("send")).not.toContain("<rect");
    expect(() => recordShapes(FAVICON.replace(/<rect[^>]*\/>/u, ""))).toThrow("one <rect>");
  });
});

describe("a listing image's size", () => {
  it("keeps Apple's window at both of Apple's sizes, and shrinks it whole on Play's shorter poster", () => {
    for (const size of [
      { width: 1320, height: 2868 },
      { width: 1206, height: 2622 },
    ])
      expect(windowOf(page("pick", "en", size))).toEqual({ width: 238, height: 410, scale: 0.72 });
    // Play's poster is 586.7 high, 130.3 short of Apple's: half of that comes off the window.
    const play = windowOf(page("pick", "en", { width: 1080, height: 1920 }));
    expect(play.width).toBe(200);
    expect(play.height).toBeCloseTo(344.83, 2);
    expect(play.height / play.scale).toBeCloseTo(410 / 0.72, 6);
  });

  it("draws the share sheet and the chat as tall as a phone's screen on Play's poster too", () => {
    for (const image of ["share", "send"] as const)
      expect(page(image, "en", { width: 1080, height: 1920 })).toMatch(
        /class="screen drawn[^"]*" style="height:717px"/u,
      );
  });
});

const checking = (png: Buffer) => () => {
  checkPng(png, LARGEST_IPHONE);
};

describe("checking a taken image", () => {
  it("passes an 8-bit RGB PNG of the size asked for", () => {
    expect(checking(pngStart(1320, 2868, 2))).not.toThrow();
  });

  it("refuses another size, an alpha channel, or a file that isn't a PNG", () => {
    expect(checking(pngStart(1206, 2622, 2))).toThrow("1206 x 2622, not 1320 x 2868");
    expect(checking(pngStart(1320, 2868, 6))).toThrow("colour type 6");
    expect(checking(Buffer.from("not a picture at all, but long enough"))).toThrow("not a PNG");
  });
});
