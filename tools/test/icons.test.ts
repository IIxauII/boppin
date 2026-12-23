import { copyFile, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { inflateSync } from "node:zlib";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { writeIcons } from "../icons.ts";

const FAVICON = fileURLToPath(new URL("../../website/public/favicon.svg", import.meta.url));

function pngHeader(png: Buffer) {
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(png.toString("latin1", 12, 16)).toBe("IHDR");
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20), bitDepth: png[24], colourType: png[25] };
}

function pixels(png: Buffer): (x: number, y: number) => number[] {
  const { width, height, colourType } = pngHeader(png);
  const channels = colourType === 6 ? 4 : 3;
  const idat: Buffer[] = [];
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) {
    if (png.toString("latin1", at + 4, at + 8) === "IDAT")
      idat.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  }
  const rows = inflateSync(Buffer.concat(idat));
  const stride = width * channels + 1;
  for (let y = 0; y < height; y++) expect(rows[y * stride], `row ${y}'s filter`).toBe(0);
  return (x, y) => [...rows.subarray(y * stride + 1 + x * channels, y * stride + 1 + (x + 1) * channels)];
}

function reach(rgbaAt: (x: number, y: number) => number[], side: number, dp: number): number {
  const centre = (side * dp) / 2;
  let furthest = 0;
  for (let y = 0; y < side * dp; y++) {
    for (let x = 0; x < side * dp; x++) {
      if (rgbaAt(x, y)[3] === 0) continue;
      furthest = Math.max(furthest, Math.hypot(x + 0.5 - centre, y + 0.5 - centre) / dp);
    }
  }
  return furthest;
}

type Band = { readonly top: number; readonly bottom: number; readonly left: number; readonly right: number };

function darkBands(rgbAt: (x: number, y: number) => number[], width: number, height: number): Band[] {
  const dark = (x: number, y: number) => rgbAt(x, y).every((channel) => channel < 128);
  const bands: Band[] = [];
  for (let y = 0; y < height; y++) {
    const inked = Array.from({ length: width }, (_, x) => x).filter((x) => dark(x, y));
    if (inked.length === 0) continue;
    const last = bands.at(-1);
    if (last?.bottom === y - 1)
      Object.assign(last, {
        bottom: y,
        left: Math.min(last.left, inked[0]!),
        right: Math.max(last.right, inked.at(-1)!),
      });
    else bands.push({ top: y, bottom: y, left: inked[0]!, right: inked.at(-1)! });
  }
  return bands;
}

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

let out: string;
let ios: string;
let safari: string;
let android: string;
let play: string;
let paths: Parameters<typeof writeIcons>[0];
beforeEach(async () => {
  out = await mkdtemp(join(tmpdir(), "icons-"));
  ios = join(out, "ios");
  safari = join(out, "safari");
  android = join(out, "android");
  play = join(out, "play");
  for (const language of ["en-US", "de-DE"]) await mkdir(join(play, language), { recursive: true });
  paths = { favicon: FAVICON, ios, safari, android, play };
});
afterEach(async () => {
  await rm(out, { recursive: true, force: true });
});

describe("the iOS icon", () => {
  it("writes the iOS icon at 1024 x 1024, without an alpha channel", async () => {
    await writeIcons(paths);
    const header = pngHeader(await readFile(join(ios, "AppIcon.png")));
    // Colour type 2 is RGB: Apple refuses an App Store icon with an alpha channel.
    expect(header).toEqual({ width: 1024, height: 1024, bitDepth: 8, colourType: 2 });
  });
});

describe("the Safari extension's icons", () => {
  it("draws the favicon in each size Apple asks for, its corners see-through", async () => {
    await writeIcons(paths);
    for (const size of [48, 64, 96, 128, 256, 512]) {
      const png = await readFile(join(safari, "images", `icon-${size}.png`));
      expect(pngHeader(png), `${size}`).toEqual({ width: size, height: size, bitDepth: 8, colourType: 6 });
      const rgbaAt = pixels(png);
      expect(rgbaAt(0, 0), `${size}'s corner`).toEqual([0, 0, 0, 0]);
      expect(rgbaAt(size / 2, 1), `${size}'s ground`).toEqual([255, 255, 255, 255]);
    }
  });
});

describe("Android's launcher icon", () => {
  it("writes Android's launcher layers at every density, 108 x 108 dp, with an alpha channel", async () => {
    await writeIcons(paths);
    for (const [density, scale] of Object.entries(DENSITIES)) {
      for (const layer of ["ic_launcher_foreground.png", "ic_launcher_monochrome.png"]) {
        const header = pngHeader(await readFile(join(android, `mipmap-${density}`, layer)));
        expect(header, `${density}/${layer}`).toEqual({
          width: 108 * scale,
          height: 108 * scale,
          bitDepth: 8,
          colourType: 6,
        });
      }
    }
  });

  it("writes the adaptive icon: the record's layer before a white ground, and the layer themed icons tint", async () => {
    await writeIcons(paths);
    const xml = await readFile(join(android, "mipmap-anydpi", "ic_launcher.xml"), "utf8");
    expect(xml).toContain('<background android:drawable="@android:color/white" />');
    expect(xml).toContain('<foreground android:drawable="@mipmap/ic_launcher_foreground" />');
    expect(xml).toContain('<monochrome android:drawable="@mipmap/ic_launcher_monochrome" />');
  });
});

describe("the record on Android's launcher icon", () => {
  // Android asks for both: no launcher's mask clips the inner 66 dp.
  it("keeps the record inside the 66 dp safe zone, and at least 48 dp across", async () => {
    await writeIcons(paths);
    const rgbaAt = pixels(await readFile(join(android, "mipmap-xxxhdpi", "ic_launcher_foreground.png")));
    const reached = reach(rgbaAt, 108, 4);
    expect(reached).toBeGreaterThanOrEqual(24);
    expect(reached).toBeLessThanOrEqual(33);
  });

  it("themes the record's dark as ink and its white label as a hole", async () => {
    await writeIcons(paths);
    const dir = join(android, "mipmap-xxxhdpi");
    const colour = pixels(await readFile(join(dir, "ic_launcher_foreground.png")));
    const themed = pixels(await readFile(join(dir, "ic_launcher_monochrome.png")));
    const dp = 4;
    const label = [60 * dp, 54 * dp] as const;
    // 25 dp right of the centre, between the disc's grooves.
    const disc = [79 * dp, 54 * dp] as const;
    expect(colour(...label)).toEqual([255, 255, 255, 255]);
    expect(themed(...label)[3]).toBe(0);
    expect(colour(...disc)).toEqual([11, 11, 11, 255]);
    expect(themed(...disc)[3]).toBeGreaterThan(230);
  });
});

describe("Play's images", () => {
  it("writes Play's icon at 512 x 512 and the feature graphic at 1024 x 500 for each language of the listing", async () => {
    await writeIcons(paths);
    for (const language of ["en-US", "de-DE"]) {
      const images = join(play, language, "images");
      // Play asks for a 32-bit PNG icon, and a 24-bit feature graphic with no alpha channel.
      expect(pngHeader(await readFile(join(images, "icon.png"))), `${language} icon`).toEqual({
        width: 512,
        height: 512,
        bitDepth: 8,
        colourType: 6,
      });
      expect(pngHeader(await readFile(join(images, "featureGraphic.png"))), `${language} feature graphic`).toEqual({
        width: 1024,
        height: 500,
        bitDepth: 8,
        colourType: 2,
      });
    }
  });

  it("refuses a Play listing with no language folder, rather than leave Play without images", async () => {
    await rm(play, { recursive: true });
    await expect(writeIcons(paths)).rejects.toThrow(/a folder per language/u);
  });
});

describe("Play's feature graphic", () => {
  it("draws the feature graphic as the wordmark above the record, centred on white, and nothing else", async () => {
    await writeIcons(paths);
    const rgbAt = pixels(await readFile(join(play, "en-US", "images", "featureGraphic.png")));
    const bands = darkBands(rgbAt, 1024, 500);
    expect(bands).toHaveLength(2);
    const wordmark = bands[0]!;
    const record = bands[1]!;
    expect((wordmark.right - wordmark.left) / (wordmark.bottom - wordmark.top)).toBeGreaterThan(2.5);
    expect(Math.abs(record.right - record.left - (record.bottom - record.top))).toBeLessThanOrEqual(1);
    for (const band of bands) expect(Math.abs((band.left + band.right) / 2 - 511.5)).toBeLessThanOrEqual(1);
  });
});

describe("icons that are there already", () => {
  it("changes nothing when the icons are current", async () => {
    await writeIcons(paths);
    expect(await writeIcons(paths)).toEqual({ changed: [] });
  });

  it("names and rewrites an icon that isn't what it draws", async () => {
    await writeIcons(paths);
    const drawn = await readFile(join(ios, "AppIcon.png"));
    const stale = join(dirname(FAVICON), "apple-touch-icon.png");
    await copyFile(stale, join(ios, "AppIcon.png"));
    const layer = join(android, "mipmap-hdpi", "ic_launcher_monochrome.png");
    const themed = await readFile(layer);
    await copyFile(join(android, "mipmap-hdpi", "ic_launcher_foreground.png"), layer);

    expect(await writeIcons(paths)).toEqual({ changed: [join(ios, "AppIcon.png"), layer] });
    expect(await readFile(join(ios, "AppIcon.png"))).toEqual(drawn);
    expect(await readFile(layer)).toEqual(themed);
  });
});
