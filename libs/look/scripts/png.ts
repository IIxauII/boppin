// PNGs of 8 bits a channel with every row unfiltered, as @boppin/tools' icon script writes them too. tools/compare/png.ts
// keeps its own: the job that compares the Screens pictures runs it with no packages installed.
import { crc32, deflateSync, inflateSync } from "node:zlib";

const SIGNATURE = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);

const COLOUR_TYPES = { 2: 4, 3: 2, 4: 6 } as const;

/** A PNG before compression: its IHDR chunk's data, and its rows, each led by its filter byte. */
export interface PngImage {
  readonly header: Uint8Array;
  readonly rows: Uint8Array;
}

/** Of grey and opacity, red, green and blue, or those and opacity, by how many channels a pixel has. */
export function pngImage(
  pixels: Uint8Array,
  width: number,
  height: number,
  channels: keyof typeof COLOUR_TYPES,
): PngImage {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, COLOUR_TYPES[channels], 0, 0, 0], 8);
  const stride = width * channels;
  const rows = new Uint8Array(height * (stride + 1));
  for (let y = 0; y < height; y++) rows.set(pixels.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  return { header, rows };
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

export function encodePng({ header, rows }: PngImage): Uint8Array {
  return Buffer.concat([
    SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", new Uint8Array()),
  ]);
}

const sameBytes = (one: Uint8Array | undefined, other: Uint8Array) =>
  one !== undefined && Buffer.compare(one, other) === 0;

/**
 * Whether the file holds the image, whatever its bytes: Node's zlib may compress the same rows differently on another
 * machine's CPU.
 */
export function holdsImage(file: Uint8Array, { header, rows }: PngImage): boolean {
  if (!sameBytes(file.subarray(0, SIGNATURE.length), SIGNATURE)) return false;
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const chunks = new Map<string, Uint8Array[]>();
  for (let at = SIGNATURE.length; at + 8 <= file.length;) {
    const length = view.getUint32(at);
    const type = new TextDecoder().decode(file.subarray(at + 4, at + 8));
    chunks.set(type, [...(chunks.get(type) ?? []), file.subarray(at + 8, at + 8 + length)]);
    at += length + 12;
  }
  if (!sameBytes(chunks.get("IHDR")?.[0], header)) return false;
  try {
    return sameBytes(inflateSync(Buffer.concat(chunks.get("IDAT") ?? [])), rows);
  } catch {
    return false;
  }
}
