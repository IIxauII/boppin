// usage: node tools/icons.ts [--check]
// Draws boppin's app icons from the record's shapes in website/public/favicon.svg: the record on
// white. --check also fails when that changed a checked-in icon, so `mise run check` catches one
// that is out of date; commit what it wrote.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync, inflateSync } from "node:zlib";
import { Resvg } from "@resvg/resvg-js";

const IOS_SIZE = 1024;

const IOS_CONTENTS = `${JSON.stringify(
  {
    images: [{ filename: "AppIcon.png", idiom: "universal", platform: "ios", size: `${IOS_SIZE}x${IOS_SIZE}` }],
    info: { author: "xcode", version: 1 },
  },
  null,
  2,
)}\n`;

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** A PNG before compression: its IHDR chunk's data, and its rows, each led by its filter byte. */
interface Image {
  header: Buffer;
  rows: Buffer;
}

/** Writes each icon that differs from what is there, and returns the paths it wrote. */
export async function writeIcons({ favicon, ios }: { favicon: string; ios: string }): Promise<{ changed: string[] }> {
  const shapes = recordShapes(await readFile(favicon, "utf8"));
  const changed: string[] = [];
  await mkdir(ios, { recursive: true });
  const icon = join(ios, "AppIcon.png");
  const image = render(shapes, IOS_SIZE);
  if (!sameImage(await readFile(icon).catch(() => null), image)) {
    await writeFile(icon, encode(image));
    changed.push(icon);
  }
  const contents = join(ios, "Contents.json");
  if ((await readFile(contents, "utf8").catch(() => null)) !== IOS_CONTENTS) {
    await writeFile(contents, IOS_CONTENTS);
    changed.push(contents);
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

/** 8-bit RGB with every row unfiltered: Apple refuses an App Store icon with an alpha channel. */
function render(shapes: string, size: number): Image {
  const rendered = new Resvg(shapes, { background: "#fff", fitTo: { mode: "width", value: size } }).render();
  if (rendered.height !== size) throw new Error(`Expected the favicon to be square; drawn ${size} wide, it is ${rendered.height} high.`);
  const rgba = rendered.pixels;
  const rows = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) rgba.copy(rows, y * (size * 3 + 1) + 1 + x * 3, (y * size + x) * 4, (y * size + x) * 4 + 3);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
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
  });
  for (const path of changed) console.log(`Wrote ${path}`);
  if (process.argv.includes("--check") && changed.length > 0) {
    console.error("The icons above were out of date with the favicon's record. Commit them.");
    process.exitCode = 1;
  }
}
