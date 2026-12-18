// usage: node tools/icons.ts [--check]
// Draws boppin's app icons and Play's from the record's shapes in website/public/favicon.svg: the
// record on white. Play's feature graphic adds the wordmark above it. --check also fails when that
// changed a checked-in image, so `mise run check` catches one that is out of date; commit what it wrote.
import type { Dirent } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ASSET_INFO } from "@boppin/look/asset-catalog";
import { encodePng, holdsImage, pngImage, type PngImage } from "@boppin/look/png";
import { Resvg } from "@resvg/resvg-js";
import { WORDMARK_SHAPES, WORDMARK_VIEW_BOX } from "@boppin/website/wordmark";

const IOS_SIZE = 1024;
const PLAY_ICON_SIZE = 512;
const FEATURE_GRAPHIC = { width: 1024, height: 500 };

/** The site's wordmark is its text colour, black on white. */
const WORDMARK_COLOUR = "#000";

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
    info: ASSET_INFO,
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

/**
 * Writes each icon that differs from what is there, and returns the paths it wrote. `play` is Play's
 * fastlane metadata folder: each language folder in it gets the icon and the feature graphic in
 * `images/`, where fastlane's supply reads them.
 */
export async function writeIcons({
  favicon,
  ios,
  android,
  play,
}: {
  readonly favicon: string;
  readonly ios: string;
  readonly android: string;
  readonly play: string;
}): Promise<{ changed: string[] }> {
  const shapes = recordShapes(await readFile(favicon, "utf8"));
  const icons = new Map<string, PngImage | string>([
    [join(ios, "AppIcon.png"), opaque(draw(shapes, IOS_SIZE, IOS_SIZE, "#fff"), IOS_SIZE, IOS_SIZE)],
    [join(ios, "Contents.json"), IOS_CONTENTS],
    [join(android, "mipmap-anydpi", "ic_launcher.xml"), ANDROID_ICON],
  ]);
  const layer = padded(shapes, ANDROID_LAYER_DP / ANDROID_SHOWN_DP);
  for (const [density, scale] of Object.entries(ANDROID_DENSITIES)) {
    const size = ANDROID_LAYER_DP * scale;
    const drawn = draw(layer, size, size);
    icons.set(join(android, `mipmap-${density}`, "ic_launcher_foreground.png"), straight(drawn, size));
    icons.set(join(android, `mipmap-${density}`, "ic_launcher_monochrome.png"), monochrome(drawn, size));
  }
  // Play asks for a 32-bit icon, though it fills the square: Play rounds the corners itself.
  const playIcon = straight(draw(shapes, PLAY_ICON_SIZE, PLAY_ICON_SIZE, "#fff"), PLAY_ICON_SIZE);
  const { width, height } = FEATURE_GRAPHIC;
  const feature = opaque(draw(featureGraphic(shapes), width, height, "#fff"), width, height);
  for (const language of await listingLanguages(play)) {
    icons.set(join(play, language, "images", "icon.png"), playIcon);
    icons.set(join(play, language, "images", "featureGraphic.png"), feature);
  }
  const changed: string[] = [];
  for (const [path, icon] of icons) {
    const there = await readFile(path).catch(() => null);
    if (typeof icon === "string" ? there?.toString("utf8") === icon : there !== null && holdsImage(there, icon))
      continue;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, typeof icon === "string" ? icon : encodePng(icon));
    changed.push(path);
  }
  return { changed };
}

/**
 * The favicon without its rounded white ground: an app icon's ground fills the square, since iOS
 * and the launchers round the corners themselves.
 */
export function recordShapes(favicon: string): string {
  const grounds = favicon.match(/<rect\b[^>]*\/>/gu) ?? [];
  if (grounds.length !== 1)
    throw new Error(`Expected the favicon to have one <rect>, its ground; it has ${grounds.length}.`);
  return favicon.replace(grounds[0], "");
}

/** The folders of a listing's languages, as libs/texts writes them: Play shows its images per language. */
async function listingLanguages(play: string): Promise<string[]> {
  const languages = (await readdir(play, { withFileTypes: true }).catch(() => []))
    .filter((entry: Readonly<Dirent>) => entry.isDirectory() && /^[a-z]{2}-[A-Z]{2}$/u.test(entry.name))
    .map((entry: Readonly<Dirent>) => entry.name);
  if (languages.length === 0)
    throw new Error(
      `Expected Play's listing in ${play} to have a folder per language, as libs/texts writes it; it has none.`,
    );
  return languages.toSorted();
}

/**
 * The wordmark above the record, centred, no slogan: Play crops nothing from a feature graphic, but
 * shows it small, so the two fill most of its height.
 */
function featureGraphic(shapes: string): string {
  const { width, height } = FEATURE_GRAPHIC;
  const wordmark = boxOf(WORDMARK_VIEW_BOX);
  const mark = { width: 440, height: (440 * wordmark.height) / wordmark.width };
  // The favicon's record is 52 of its 64 units across, so its square is drawn larger than the record.
  const across = 220;
  const square = (across * 64) / 52;
  const gap = 36;
  const top = (height - mark.height - gap - across) / 2;
  const recordTop = top + mark.height + gap;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<svg x="${(width - mark.width) / 2}" y="${top}" width="${mark.width}" height="${mark.height}" viewBox="${WORDMARK_VIEW_BOX}" fill="${WORDMARK_COLOUR}">${WORDMARK_SHAPES}</svg>
${shapes.replace(/<svg\b/u, `<svg x="${(width - square) / 2}" y="${recordTop - (square - across) / 2}" width="${square}" height="${square}"`)}
</svg>`;
}

function boxOf(viewBox: string): { x: number; y: number; width: number; height: number } {
  const [x = NaN, y = NaN, width = NaN, height = NaN] = viewBox.split(/[\s,]+/u).map(Number);
  if ([x, y, width, height].some((n) => Number.isNaN(n)))
    throw new Error(`Expected a viewBox of four numbers, not "${viewBox}".`);
  return { x, y, width, height };
}

function padded(shapes: string, scale: number): string {
  const [attribute = "", viewBox = ""] = /viewBox="([^"]*)"/u.exec(shapes) ?? [];
  const { x, y, width, height } = boxOf(viewBox);
  const room = (scale - 1) / 2;
  return shapes.replace(
    attribute,
    `viewBox="${x - width * room} ${y - height * room} ${width * scale} ${height * scale}"`,
  );
}

/** RGBA with each colour multiplied by its alpha, as resvg draws it. */
function draw(svg: string, width: number, height: number, background?: string): Buffer {
  const rendered = new Resvg(svg, {
    ...(background !== undefined && { background }),
    fitTo: { mode: "width", value: width },
  }).render();
  if (rendered.height !== height)
    throw new Error(`Expected the drawing to be ${width} x ${height}; it is ${rendered.height} high.`);
  return rendered.pixels;
}

/** RGB: Apple refuses an App Store icon with an alpha channel, and Play a feature graphic with one. */
function opaque(drawn: Buffer, width: number, height: number): PngImage {
  const pixels = Buffer.alloc(width * height * 3);
  for (let at = 0; at < width * height; at++) drawn.copy(pixels, at * 3, at * 4, at * 4 + 3);
  return pngImage(pixels, width, height, 3);
}

/** RGBA as PNG holds it, each colour no longer multiplied by its alpha. */
function straight(drawn: Buffer, size: number): PngImage {
  const pixels = Buffer.from(drawn);
  for (let at = 0; at < pixels.length; at += 4) {
    const alpha = pixels.readUInt8(at + 3);
    for (let c = at; c < at + 3; c++) pixels[c] = alpha === 0 ? 0 : Math.round((pixels.readUInt8(c) * 255) / alpha);
  }
  return pngImage(pixels, size, size, 4);
}

/**
 * Android's themed icon reads only the alpha of this layer and tints it, so the record's dark
 * becomes the ink and its white label a hole: each pixel is as opaque as it is dark.
 */
function monochrome(drawn: Buffer, size: number): PngImage {
  const pixels = Buffer.alloc(drawn.length);
  for (let at = 0; at < drawn.length; at += 4) {
    // With colours multiplied by alpha, alpha less the light is the dark: alpha * (1 - luminance).
    const light = 0.2126 * drawn.readUInt8(at) + 0.7152 * drawn.readUInt8(at + 1) + 0.0722 * drawn.readUInt8(at + 2);
    pixels[at + 3] = Math.max(0, Math.round(drawn.readUInt8(at + 3) - light));
  }
  return pngImage(pixels, size, size, 4);
}

if (process.argv[1] === import.meta.filename) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const { changed } = await writeIcons({
    favicon: join(root, "website/public/favicon.svg"),
    ios: join(root, "ios/App/Assets.xcassets/AppIcon.appiconset"),
    android: join(root, "android/app/src/main/res"),
    play: join(root, "android/fastlane/metadata/android"),
  });
  for (const path of changed) console.log(`Wrote ${path}`);
  if (process.argv.includes("--check") && changed.length > 0) {
    console.error("The icons above were out of date with the favicon's record. Commit them.");
    process.exitCode = 1;
  }
}
