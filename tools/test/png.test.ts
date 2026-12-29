import { crc32, deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { readPng } from "../compare/png.ts";

// Written by encoders other than ours: Python's zlib, with rows 0 to 4 set to PNG's filters 0 to 4 and the data split
// over two IDAT chunks after a tEXt chunk, and Chromium's canvas.
const PYTHON_RGB =
  "iVBORw0KGgoAAAANSUhEUgAAAAMAAAAFCAIAAAAPE8H1AAAAD3RFWHRDb21tZW50AGZpeHR1cmWXD8ZYAAAABUlEQVR4nGNgYBBm010AAAAySURBVD/hxn6ih/0EI7fNCTcGVSBi4jZl4DZV5Tb1YhbLS9GUPqUpHcsCEmNQ5WbwAgAZ9Am6M74SbgAAAABJRU5ErkJggg==";
const PYTHON_RGBA =
  "iVBORw0KGgoAAAANSUhEUgAAAAMAAAAFCAYAAACAcVaiAAAAD3RFWHRDb21tZW50AGZpeHR1cmWXD8ZYAAAABUlEQVR4nGNgYBBm010AAAA9SURBVD/x3439xPUe9hPrGbltTnxzY1C9AcJM3KYM37lNVYHY6zuzWF5Knqb0qRea0rEvWMAyDEAZBq/vAAkgFu1CsiGfAAAAAElFTkSuQmCC";
const CHROMIUM_RGBA =
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAYAAAC09K7GAAAALUlEQVR4AWTIMQ0AIAwAwU91IQcRCMMBIthZEfFdm3S45QJ08F1cN8dgPqoWCQAA//9/n4NXAAAABklEQVQDAB4ZEx/5tJ9aAAAAAElFTkSuQmCC";

const bytes = (base64: string) => new Uint8Array(Buffer.from(base64, "base64"));
const SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pngChunk(type: string, body: Uint8Array): Uint8Array {
  const typed = Buffer.concat([Buffer.from(type, "latin1"), body]);
  const out = Buffer.alloc(typed.length + 8);
  out.writeUInt32BE(body.length, 0);
  typed.copy(out, 4);
  out.writeUInt32BE(crc32(typed), typed.length + 4);
  return out;
}

function customPng(width: number, height: number, raw: Uint8Array): Uint8Array {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    SIGNATURE,
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", new Uint8Array()),
  ]);
}

function pixelsOf(picture: {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}): number[][][] {
  const rows: number[][][] = [];
  for (let y = 0; y < picture.height; y++) {
    const row: number[][] = [];
    for (let x = 0; x < picture.width; x++) {
      const at = (y * picture.width + x) * 4;
      row.push([...picture.rgba.subarray(at, at + 4)]);
    }
    rows.push(row);
  }
  return rows;
}

describe("reading a PNG without alpha", () => {
  it("reads an RGB picture through every row filter, with each pixel made opaque", () => {
    const picture = readPng(bytes(PYTHON_RGB));
    expect([picture.width, picture.height]).toEqual([3, 5]);
    expect(pixelsOf(picture)).toEqual([
      [
        [0, 7, 200, 255],
        [70, 7, 200, 255],
        [140, 7, 200, 255],
      ],
      [
        [11, 60, 200, 255],
        [81, 60, 237, 255],
        [151, 60, 18, 255],
      ],
      [
        [22, 113, 200, 255],
        [92, 113, 18, 255],
        [162, 113, 92, 255],
      ],
      [
        [33, 166, 200, 255],
        [103, 166, 55, 255],
        [173, 166, 166, 255],
      ],
      [
        [44, 219, 200, 255],
        [114, 219, 92, 255],
        [184, 219, 240, 255],
      ],
    ]);
  });
});

describe("reading a PNG with alpha", () => {
  it("reads an RGBA picture's alpha as it is", () => {
    expect(pixelsOf(readPng(bytes(PYTHON_RGBA)))).toEqual([
      [
        [0, 7, 200, 255],
        [70, 7, 200, 215],
        [140, 7, 200, 175],
      ],
      [
        [11, 60, 200, 246],
        [81, 60, 237, 206],
        [151, 60, 18, 166],
      ],
      [
        [22, 113, 200, 237],
        [92, 113, 18, 197],
        [162, 113, 92, 157],
      ],
      [
        [33, 166, 200, 228],
        [103, 166, 55, 188],
        [173, 166, 166, 148],
      ],
      [
        [44, 219, 200, 219],
        [114, 219, 92, 179],
        [184, 219, 240, 139],
      ],
    ]);
  });
});

describe("reading a browser's PNG", () => {
  it("reads a picture from a browser's own encoder", () => {
    expect(pixelsOf(readPng(bytes(CHROMIUM_RGBA)))).toEqual([
      [
        [0, 0, 255, 255],
        [60, 0, 235, 255],
        [120, 0, 215, 255],
        [180, 0, 195, 255],
      ],
      [
        [0, 100, 225, 255],
        [60, 100, 205, 255],
        [120, 100, 185, 255],
        [180, 100, 165, 255],
      ],
      [
        [0, 200, 195, 255],
        [60, 200, 175, 255],
        [120, 200, 155, 255],
        [180, 200, 135, 255],
      ],
    ]);
  });
});

describe("a file that can't be read as a PNG", () => {
  it("refuses a 16-bit picture by name instead of reading it wrong", () => {
    const sixteenBit = bytes(PYTHON_RGB);
    sixteenBit[24] = 16;
    expect(() => readPng(sixteenBit)).toThrow(/bit depth 16/u);
  });

  it("refuses a file that isn't a PNG", () => {
    expect(() => readPng(new TextEncoder().encode("GIF89a"))).toThrow(/not a PNG/u);
  });

  it("refuses a PNG with zero width or zero height", () => {
    expect(() => readPng(customPng(0, 1, new Uint8Array()))).toThrow(/zero dimension/u);
    expect(() => readPng(customPng(1, 0, new Uint8Array()))).toThrow(/zero dimension/u);
  });

  it("refuses a truncated chunk header, chunk body or IHDR", () => {
    expect(() => readPng(Buffer.concat([SIGNATURE, new Uint8Array([0, 0, 0])]))).toThrow(/truncated PNG chunk/u);
    const shortBody = bytes(PYTHON_RGB).subarray(0, 20);
    expect(() => readPng(shortBody)).toThrow(/truncated PNG chunk/u);
    const shortIhdr = Buffer.concat([
      SIGNATURE,
      pngChunk("IHDR", new Uint8Array(8)),
      pngChunk("IEND", new Uint8Array()),
    ]);
    expect(() => readPng(shortIhdr)).toThrow(/truncated IHDR chunk/u);
  });

  it("refuses decompressed image data that is too short or too long", () => {
    // 1x1 RGBA needs (1 * 4 + 1) * 1 = 5 bytes.
    expect(() => readPng(customPng(1, 1, new Uint8Array(4)))).toThrow(/PNG image data is 4 bytes, expected 5/u);
    expect(() => readPng(customPng(1, 1, new Uint8Array(6)))).toThrow(RangeError);
  });
});
