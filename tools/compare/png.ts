import { crc32, deflateSync, inflateSync } from "node:zlib";

export interface Picture {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const CHANNELS: Record<number, number> = { 2: 3, 6: 4 };

export function readPng(bytes: Uint8Array): Picture {
  if (!SIGNATURE.every((byte, i) => bytes[i] === byte)) throw new Error("not a PNG");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0;
  let height = 0;
  let channels = 0;
  const data: Uint8Array[] = [];
  for (let at = SIGNATURE.length; at < bytes.length;) {
    if (at + 12 > bytes.length) throw new Error("truncated PNG chunk");
    const length = view.getUint32(at);
    if (at + 12 + length > bytes.length) throw new Error("truncated PNG chunk");
    const type = String.fromCodePoint(...bytes.subarray(at + 4, at + 8));
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      if (length < 13) throw new Error("truncated IHDR chunk");
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      if (width === 0 || height === 0) throw new Error(`PNG has zero dimension (${width} x ${height})`);
      const [depth, colourType, , , interlace] = body.subarray(8, 13);
      channels = CHANNELS[colourType ?? -1] ?? 0;
      if (depth !== 8 || channels === 0 || interlace !== 0) {
        throw new Error(
          `only 8-bit RGB or RGBA PNGs without interlacing are read (bit depth ${depth}, colour type ${colourType}, interlace ${interlace})`,
        );
      }
    } else if (type === "IDAT") {
      data.push(body);
    } else if (type === "IEND") {
      break;
    }
    at += 12 + length;
  }
  if (channels === 0) throw new Error("a PNG without an IHDR chunk");
  const expectedLength = (width * channels + 1) * height;
  const raw = inflateSync(Buffer.concat(data), { maxOutputLength: expectedLength });
  if (raw.length !== expectedLength) {
    throw new Error(`PNG image data is ${raw.length} bytes, expected ${expectedLength}`);
  }
  return { width, height, rgba: toRgba(unfilter(raw, width, height, channels), channels) };
}

export function writePng(picture: Picture): Uint8Array {
  const stride = picture.width * 4;
  const raw = new Uint8Array((stride + 1) * picture.height);
  for (let y = 0; y < picture.height; y++)
    raw.set(picture.rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, picture.width);
  view.setUint32(4, picture.height);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    new Uint8Array(SIGNATURE),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", new Uint8Array()),
  ]);
}

function chunk(type: string, body: Uint8Array): Uint8Array {
  const typed = Buffer.concat([Buffer.from(type, "latin1"), body]);
  const out = Buffer.alloc(typed.length + 8);
  out.writeUInt32BE(body.length, 0);
  typed.copy(out, 4);
  out.writeUInt32BE(crc32(typed), typed.length + 4);
  return out;
}

const byteAt = (bytes: Uint8Array, at: number): number => bytes[at] ?? 0;

function unfilter(raw: Uint8Array, width: number, height: number, channels: number): Uint8Array {
  const stride = width * channels;
  const out = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const at = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? byteAt(out, at + i - channels) : 0;
      const b = y > 0 ? byteAt(out, at - stride + i) : 0;
      const c = i >= channels && y > 0 ? byteAt(out, at - stride + i - channels) : 0;
      out[at + i] = (byteAt(row, i) + predict(filter, a, b, c)) & 0xff;
    }
  }
  return out;
}

function predict(filter: number | undefined, a: number, b: number, c: number): number {
  switch (filter) {
    case 0:
      return 0;
    case 1:
      return a;
    case 2:
      return b;
    case 3:
      return (a + b) >> 1;
    case 4:
      return paeth(a, b, c);
    default:
      throw new Error(`unknown PNG row filter ${filter}`);
  }
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function toRgba(pixels: Uint8Array, channels: number): Uint8Array {
  if (channels === 4) return pixels;
  const rgba = new Uint8Array((pixels.length / 3) * 4);
  for (let i = 0, j = 0; i < pixels.length; i += 3, j += 4) {
    rgba[j] = byteAt(pixels, i);
    rgba[j + 1] = byteAt(pixels, i + 1);
    rgba[j + 2] = byteAt(pixels, i + 2);
    rgba[j + 3] = 255;
  }
  return rgba;
}
