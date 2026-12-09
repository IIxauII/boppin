// usage: node tools/icons.ts [--check]
// Draws boppin's app icons from the record's shapes in website/public/favicon.svg: the record on
// white. --check also fails when that changed a checked-in icon, so `mise run check` catches one
// that is out of date; commit what it wrote.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync, inflateSync } from "node:zlib";
import { Resvg } from "@resvg/resvg-js";

const IOS_SIZE = 1024;

/**
 * An adaptive icon's layers are 108 x 108 dp, of which a launcher's mask shows at most the inner
 * 72 and always the inner 66: the favicon's square fills those 72, as it fills the iOS icon.
 */
const ANDROID_LAYER_DP = 108;
const ANDROID_SHOWN_DP = 72;

/** Each density's scale over mdpi, where 1 dp is 1 px. */
const ANDROID_DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const IOS_CONTENTS = `${JSON.stringify(
  {
    images: [{ filename: "AppIcon.png", idiom: "universal", platform: "ios", size: `${IOS_SIZE}x${IOS_SIZE}` }],
    info: { author: "xcode", version: 1 },
  },
  null,
  2,
)}\n`;

// minSdk is 26, the first Android with adaptive icons, so no older launcher needs a PNG of the whole icon.
const ANDROID_ICON = `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by tools/icons.ts from the favicon's record: run \`mise run //tools:icons\`, not an edit here. -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@android:color/white" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />
</adaptive-icon>
`;

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** A PNG before compression: its IHDR chunk's data, and its rows, each led by its filter byte. */
interface Image {
  header: Buffer;
  rows: Buffer;
}

/** Writes each icon that differs from what is there, and returns the paths it wrote. */
export async function writeIcons({ favicon, ios, android }: { favicon: string; ios: string; android: string }): Promise<{ changed: string[] }> {
  const shapes = recordShapes(await readFile(favicon, "utf8"));
  const icons = new Map<string, Image | string>([
    [join(ios, "AppIcon.png"), opaque(draw(shapes, IOS_SIZE, "#fff"), IOS_SIZE)],
    [join(ios, "Contents.json"), IOS_CONTENTS],
  ]);
  icons.set(join(android, "mipmap-anydpi", "ic_launcher.xml"), ANDROID_ICON);
  const layer = padded(shapes, ANDROID_LAYER_DP / ANDROID_SHOWN_DP);
  for (const [density, scale] of Object.entries(ANDROID_DENSITIES)) {
    const size = ANDROID_LAYER_DP * scale;
    const drawn = draw(layer, size);
    icons.set(join(android, `mipmap-${density}`, "ic_launcher_foreground.png"), straight(drawn, size));
    icons.set(join(android, `mipmap-${density}`, "ic_launcher_monochrome.png"), monochrome(drawn, size));
  }
  const changed: string[] = [];
  for (const [path, icon] of icons) {
    const there = await readFile(path).catch(() => null);
    if (typeof icon === "string" ? there?.toString("utf8") === icon : sameImage(there, icon)) continue;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, typeof icon === "string" ? icon : encode(icon));
    changed.push(path);
  }
  return { changed };
}

/**
 * The favicon without its rounded white ground: an app icon's ground fills the square, since iOS
 * and the launchers round the corners themselves.
 */
export function recordShapes(favicon: string): string {
  const grounds = favicon.match(/<rect\b[^>]*\/>/g) ?? [];
  if (grounds.length !== 1) throw new Error(`Expected the favicon to have one <rect>, its ground; it has ${grounds.length}.`);
  return favicon.replace(grounds[0]!, "");
}

function padded(shapes: string, scale: number): string {
  const viewBox = shapes.match(/viewBox="([^"]*)"/);
  const [x, y, width, height] = (viewBox?.[1] ?? "").split(/[\s,]+/).map(Number);
  if (viewBox === null || [x, y, width, height].some((n) => n === undefined || Number.isNaN(n))) {
    throw new Error("Expected the favicon's <svg> to have a viewBox of four numbers.");
  }
  const room = (scale - 1) / 2;
  return shapes.replace(viewBox[0], `viewBox="${x! - width! * room} ${y! - height! * room} ${width! * scale} ${height! * scale}"`);
}

/** RGBA with each colour multiplied by its alpha, as resvg draws it. */
function draw(shapes: string, size: number, background?: string): Buffer {
  const rendered = new Resvg(shapes, { background, fitTo: { mode: "width", value: size } }).render();
  if (rendered.height !== size) throw new Error(`Expected the favicon to be square; drawn ${size} wide, it is ${rendered.height} high.`);
  return rendered.pixels;
}

/** RGB: Apple refuses an App Store icon with an alpha channel. */
function opaque(drawn: Buffer, size: number): Image {
  const pixels = Buffer.alloc(size * size * 3);
  for (let at = 0; at < size * size; at++) drawn.copy(pixels, at * 3, at * 4, at * 4 + 3);
  return image(pixels, size, 3);
}

/** RGBA as PNG holds it, each colour no longer multiplied by its alpha. */
function straight(drawn: Buffer, size: number): Image {
  const pixels = Buffer.from(drawn);
  for (let at = 0; at < pixels.length; at += 4) {
    const alpha = pixels[at + 3]!;
    for (let c = at; c < at + 3; c++) pixels[c] = alpha === 0 ? 0 : Math.round((pixels[c]! * 255) / alpha);
  }
  return image(pixels, size, 4);
}

/**
 * Android's themed icon reads only the alpha of this layer and tints it, so the record's dark
 * becomes the ink and its white label a hole: each pixel is as opaque as it is dark.
 */
function monochrome(drawn: Buffer, size: number): Image {
  const pixels = Buffer.alloc(drawn.length);
  for (let at = 0; at < drawn.length; at += 4) {
    // With colours multiplied by alpha, alpha less the light is the dark: alpha * (1 - luminance).
    const light = 0.2126 * drawn[at]! + 0.7152 * drawn[at + 1]! + 0.0722 * drawn[at + 2]!;
    pixels[at + 3] = Math.max(0, Math.round(drawn[at + 3]! - light));
  }
  return image(pixels, size, 4);
}

function image(pixels: Buffer, size: number, channels: 3 | 4): Image {
  const stride = size * channels;
  const rows = Buffer.alloc(size * (stride + 1));
  for (let y = 0; y < size; y++) pixels.copy(rows, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, channels === 4 ? 6 : 2, 0, 0, 0], 8);
  return { header, rows };
}

function encode({ header, rows }: Image): Buffer {
  return Buffer.concat([
    SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Compares the image, not the file's bytes: Node's zlib may compress the same rows differently on
 * another machine's CPU.
 */
function sameImage(file: Buffer | null, { header, rows }: Image): boolean {
  if (file === null || !file.subarray(0, 8).equals(SIGNATURE)) return false;
  const chunks = new Map<string, Buffer[]>();
  for (let at = 8; at + 8 <= file.length; ) {
    const length = file.readUInt32BE(at);
    const type = file.toString("latin1", at + 4, at + 8);
    chunks.set(type, [...(chunks.get(type) ?? []), file.subarray(at + 8, at + 8 + length)]);
    at += length + 12;
  }
  if (!chunks.get("IHDR")?.[0]?.equals(header)) return false;
  try {
    return inflateSync(Buffer.concat(chunks.get("IDAT") ?? [])).equals(rows);
  } catch {
    return false;
  }
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typed = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typed));
  return Buffer.concat([length, typed, crc]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const { changed } = await writeIcons({
    favicon: join(root, "website/public/favicon.svg"),
    ios: join(root, "ios/App/Assets.xcassets/AppIcon.appiconset"),
    android: join(root, "android/app/src/main/res"),
  });
  for (const path of changed) console.log(`Wrote ${path}`);
  if (process.argv.includes("--check") && changed.length > 0) {
    console.error("The icons above were out of date with the favicon's record. Commit them.");
    process.exitCode = 1;
  }
}
