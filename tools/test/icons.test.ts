import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { inflateSync } from "node:zlib";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { writeIcons } from "../icons.ts";

const FAVICON = fileURLToPath(new URL("../../website/public/favicon.svg", import.meta.url));

/** Width, height and colour type from a PNG's IHDR chunk, which always comes first. */
function pngHeader(png: Buffer) {
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(png.toString("latin1", 12, 16)).toBe("IHDR");
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20), bitDepth: png[24], colourType: png[25] };
}

/** The pixels of an 8-bit RGBA PNG whose rows are all unfiltered, as the icon script writes them. */
function pixels(png: Buffer): (x: number, y: number) => number[] {
  const { width, height } = pngHeader(png);
  const idat: Buffer[] = [];
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) {
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") idat.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  }
  const rows = inflateSync(Buffer.concat(idat));
  const stride = width * 4 + 1;
  for (let y = 0; y < height; y++) expect(rows[y * stride], `row ${y}'s filter`).toBe(0);
  return (x, y) => [...rows.subarray(y * stride + 1 + x * 4, y * stride + 1 + x * 4 + 4)];
}

/** Android's densities and their scale over mdpi, where 1 dp is 1 px. */
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

describe("the icon script", () => {
  let out: string;
  let ios: string;
  let android: string;
  beforeEach(async () => {
    out = await mkdtemp(join(tmpdir(), "icons-"));
    ios = join(out, "ios");
    android = join(out, "android");
  });
  afterEach(async () => {
    await rm(out, { recursive: true, force: true });
  });

  it("writes the iOS icon at 1024 x 1024, without an alpha channel", async () => {
    await writeIcons({ favicon: FAVICON, ios, android });
    const header = pngHeader(await readFile(join(ios, "AppIcon.png")));
    // Colour type 2 is RGB: Apple refuses an App Store icon with an alpha channel.
    expect(header).toEqual({ width: 1024, height: 1024, bitDepth: 8, colourType: 2 });
  });

  it("writes Android's launcher layers at every density, 108 x 108 dp, with an alpha channel", async () => {
    await writeIcons({ favicon: FAVICON, ios, android });
    for (const [density, scale] of Object.entries(DENSITIES)) {
      for (const layer of ["ic_launcher_foreground.png", "ic_launcher_monochrome.png"]) {
        const header = pngHeader(await readFile(join(android, `mipmap-${density}`, layer)));
        // Colour type 6 is RGBA: the white ground is its own layer, behind these.
        expect(header, `${density}/${layer}`).toEqual({ width: 108 * scale, height: 108 * scale, bitDepth: 8, colourType: 6 });
      }
    }
  });

  it("writes the adaptive icon: the record's layer before a white ground, and the layer themed icons tint", async () => {
    await writeIcons({ favicon: FAVICON, ios, android });
    const xml = await readFile(join(android, "mipmap-anydpi", "ic_launcher.xml"), "utf8");
    expect(xml).toContain('<background android:drawable="@android:color/white" />');
    expect(xml).toContain('<foreground android:drawable="@mipmap/ic_launcher_foreground" />');
    expect(xml).toContain('<monochrome android:drawable="@mipmap/ic_launcher_monochrome" />');
  });

  // Android's numbers: a logo at least 48 dp and inside the 66 dp no launcher's mask clips.
  it("keeps the record inside the 66 dp safe zone, and at least 48 dp across", async () => {
    await writeIcons({ favicon: FAVICON, ios, android });
    const rgbaAt = pixels(await readFile(join(android, "mipmap-xxxhdpi", "ic_launcher_foreground.png")));
    const dp = 4;
    const centre = 54 * dp;
    let reach = 0;
    for (let y = 0; y < 108 * dp; y++) {
      for (let x = 0; x < 108 * dp; x++) {
        if (rgbaAt(x, y)[3] === 0) continue;
        reach = Math.max(reach, Math.hypot(x + 0.5 - centre, y + 0.5 - centre) / dp);
      }
    }
    expect(reach).toBeGreaterThanOrEqual(24);
    expect(reach).toBeLessThanOrEqual(33);
  });

  it("themes the record's dark as ink and its white label as a hole", async () => {
    await writeIcons({ favicon: FAVICON, ios, android });
    const dir = join(android, "mipmap-xxxhdpi");
    const colour = pixels(await readFile(join(dir, "ic_launcher_foreground.png")));
    const themed = pixels(await readFile(join(dir, "ic_launcher_monochrome.png")));
    const dp = 4;
    // 6 dp right of the centre is on the label, 25 dp right on the black disc between its grooves.
    const label = [60 * dp, 54 * dp] as const;
    const disc = [79 * dp, 54 * dp] as const;
    expect(colour(...label)).toEqual([255, 255, 255, 255]);
    expect(themed(...label)[3]).toBe(0);
    expect(colour(...disc)).toEqual([11, 11, 11, 255]);
    expect(themed(...disc)[3]).toBeGreaterThan(230);
  });

  it("changes nothing when the icons are current", async () => {
    await writeIcons({ favicon: FAVICON, ios, android });
    expect(await writeIcons({ favicon: FAVICON, ios, android })).toEqual({ changed: [] });
  });

  it("names and rewrites an icon that isn't what it draws", async () => {
    await writeIcons({ favicon: FAVICON, ios, android });
    const drawn = await readFile(join(ios, "AppIcon.png"));
    const stale = join(dirname(FAVICON), "apple-touch-icon.png");
    await copyFile(stale, join(ios, "AppIcon.png"));
    const layer = join(android, "mipmap-hdpi", "ic_launcher_monochrome.png");
    const themed = await readFile(layer);
    await copyFile(join(android, "mipmap-hdpi", "ic_launcher_foreground.png"), layer);

    expect(await writeIcons({ favicon: FAVICON, ios, android })).toEqual({ changed: [join(ios, "AppIcon.png"), layer] });
    expect(await readFile(join(ios, "AppIcon.png"))).toEqual(drawn);
    expect(await readFile(layer)).toEqual(themed);
  });
});
