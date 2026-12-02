import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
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

describe("the icon script", () => {
  let ios: string;
  beforeEach(async () => {
    ios = await mkdtemp(join(tmpdir(), "icons-"));
  });
  afterEach(async () => {
    await rm(ios, { recursive: true, force: true });
  });

  it("writes the iOS icon at 1024 x 1024, without an alpha channel", async () => {
    await writeIcons({ favicon: FAVICON, ios });
    const header = pngHeader(await readFile(join(ios, "AppIcon.png")));
    // Colour type 2 is RGB: Apple refuses an App Store icon with an alpha channel.
    expect(header).toEqual({ width: 1024, height: 1024, bitDepth: 8, colourType: 2 });
  });

  it("changes nothing when the icons are current", async () => {
    await writeIcons({ favicon: FAVICON, ios });
    expect(await writeIcons({ favicon: FAVICON, ios })).toEqual({ changed: [] });
  });

  it("names and rewrites an icon that isn't what it draws", async () => {
    await writeIcons({ favicon: FAVICON, ios });
    const drawn = await readFile(join(ios, "AppIcon.png"));
    const stale = join(dirname(FAVICON), "apple-touch-icon.png");
    await copyFile(stale, join(ios, "AppIcon.png"));

    expect(await writeIcons({ favicon: FAVICON, ios })).toEqual({ changed: [join(ios, "AppIcon.png")] });
    expect(await readFile(join(ios, "AppIcon.png"))).toEqual(drawn);
  });
});
