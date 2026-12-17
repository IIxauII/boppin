// The paper grain's tile for the boppin apps, drawn as boppin.de's browser draws its SVG filter: SVG 1.1's
// reference code for feTurbulence (https://www.w3.org/TR/SVG11/filters.html#feTurbulenceElement), fractal noise,
// stitched so the tile repeats with no seam. A browser stitches the filter's region, a little wider than the
// tile, so its tile shows a seam no one sees; this one has none.
import { crc32, deflateSync, inflateSync } from "node:zlib";
import { GRAIN } from "../src/look.ts";
import type { Rgba } from "../src/values.ts";

const B_SIZE = 0x100;
const BM = 0xff;
const PERLIN_N = 0x1000;
const RAND_M = 2147483647;
const RAND_A = 16807;
const RAND_Q = 127773;
const RAND_R = 2836;

function random(seed: number): number {
  const result = RAND_A * (seed % RAND_Q) - RAND_R * Math.floor(seed / RAND_Q);
  return result <= 0 ? result + RAND_M : result;
}

interface Lattice {
  selector: number[];
  gradient: [number, number][];
}

// Channel 0, red, alone: the grain's colour matrix reads no other. The seed is feTurbulence's default, 0.
function lattice(): Lattice {
  let seed = 1;
  const gradients: [number, number][][] = [[], [], [], []];
  const selector: number[] = [];
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i < B_SIZE; i++) {
      selector[i] = i;
      const pair: number[] = [];
      for (let j = 0; j < 2; j++) {
        seed = random(seed);
        pair.push(((seed % (B_SIZE + B_SIZE)) - B_SIZE) / B_SIZE);
      }
      const [x = 0, y = 0] = pair;
      const s = Math.sqrt(x * x + y * y);
      (gradients[k] as [number, number][])[i] = [x / s, y / s];
    }
  }
  for (let i = B_SIZE - 1; i > 0; i--) {
    const k = selector[i] as number;
    seed = random(seed);
    const j = seed % B_SIZE;
    selector[i] = selector[j] as number;
    selector[j] = k;
  }
  const gradient = gradients[0] as [number, number][];
  for (let i = 0; i < B_SIZE + 2; i++) {
    selector[B_SIZE + i] = selector[i] as number;
    gradient[B_SIZE + i] = gradient[i] as [number, number];
  }
  return { selector, gradient };
}

interface Stitch {
  width: number;
  height: number;
  wrapX: number;
  wrapY: number;
}

function noise2({ selector, gradient }: Lattice, x: number, y: number, stitch: Stitch): number {
  const sCurve = (t: number) => t * t * (3 - 2 * t);
  const lerp = (t: number, a: number, b: number) => a + t * (b - a);
  let t = x + PERLIN_N;
  let bx0 = Math.trunc(t);
  let bx1 = bx0 + 1;
  const rx0 = t - Math.trunc(t);
  const rx1 = rx0 - 1;
  t = y + PERLIN_N;
  let by0 = Math.trunc(t);
  let by1 = by0 + 1;
  const ry0 = t - Math.trunc(t);
  const ry1 = ry0 - 1;
  if (bx0 >= stitch.wrapX) bx0 -= stitch.width;
  if (bx1 >= stitch.wrapX) bx1 -= stitch.width;
  if (by0 >= stitch.wrapY) by0 -= stitch.height;
  if (by1 >= stitch.wrapY) by1 -= stitch.height;
  bx0 &= BM;
  bx1 &= BM;
  by0 &= BM;
  by1 &= BM;
  const i = selector[bx0] as number;
  const j = selector[bx1] as number;
  const q = (index: number) => gradient[selector[index] as number] as [number, number];
  const sx = sCurve(rx0);
  const sy = sCurve(ry0);
  let g = q(i + by0);
  let u = rx0 * g[0] + ry0 * g[1];
  g = q(j + by0);
  let v = rx1 * g[0] + ry0 * g[1];
  const a = lerp(sx, u, v);
  g = q(i + by1);
  u = rx0 * g[0] + ry1 * g[1];
  g = q(j + by1);
  v = rx1 * g[0] + ry1 * g[1];
  const b = lerp(sx, u, v);
  return lerp(sy, a, b);
}

/** The noise's red channel, 0 to 1, at a point of a tile `side` wide that repeats. */
export function grainNoise(side: number, baseFrequency: number, octaves: number): (px: number, py: number) => number {
  const lat = lattice();
  const low = Math.floor(side * baseFrequency) / side;
  const high = Math.ceil(side * baseFrequency) / side;
  const frequency = low === 0 || baseFrequency / low < high / baseFrequency ? low : high;
  const width = Math.trunc(side * frequency + 0.5);
  return (px, py) => {
    const stitch = { width, height: width, wrapX: PERLIN_N + width, wrapY: PERLIN_N + width };
    let x = px * frequency;
    let y = py * frequency;
    let sum = 0;
    let ratio = 1;
    for (let octave = 0; octave < octaves; octave++) {
      sum += noise2(lat, x, y, stitch) / ratio;
      x *= 2;
      y *= 2;
      ratio *= 2;
      stitch.width *= 2;
      stitch.wrapX = 2 * stitch.wrapX - PERLIN_N;
      stitch.height *= 2;
      stitch.wrapY = 2 * stitch.wrapY - PERLIN_N;
    }
    return Math.min(1, Math.max(0, (sum + 1) / 2));
  };
}

/** The tile's pixels in grey and opacity, two bytes each, row by row: the ink at strength × noise − strength / offsetDivisor. */
export function grainPixels(mode: "light" | "dark"): Uint8Array {
  const { tile, baseFrequency, octaves, lightStrength, darkStrength, offsetDivisor } = GRAIN.values;
  const side = tile.value as number;
  const strength = (mode === "light" ? lightStrength.value : darkStrength.value) as number;
  const offset = strength / (offsetDivisor.value as number);
  const ink: Rgba = GRAIN.ink[mode];
  const noise = grainNoise(side, baseFrequency.value as number, octaves.value as number);
  const pixels = new Uint8Array(side * side * 2);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const index = (y * side + x) * 2;
      pixels[index] = ink.r;
      pixels[index + 1] = Math.round(Math.min(1, Math.max(0, strength * noise(x, y) - offset)) * 255);
    }
  }
  return pixels;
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

const SIGNATURE = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);

/** A grey and opacity PNG, 8 bits each, every row unfiltered. */
export function png(side: number, pixels: Uint8Array): Uint8Array {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, side);
  view.setUint32(4, side);
  header.set([8, 4, 0, 0, 0], 8);
  const rows = new Uint8Array(side * (side * 2 + 1));
  for (let y = 0; y < side; y++) rows.set(pixels.subarray(y * side * 2, (y + 1) * side * 2), y * (side * 2 + 1) + 1);
  const parts = [SIGNATURE, chunk("IHDR", header), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", new Uint8Array())];
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** The pixels of a PNG that `png` wrote, so a file is compared by what it shows, not by how zlib packed it. */
export function pngPixels(file: Uint8Array): { side: number; pixels: Uint8Array } | undefined {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (!SIGNATURE.every((byte, index) => file[index] === byte)) return undefined;
  let at = 8;
  let side = 0;
  const data: Uint8Array[] = [];
  while (at + 8 <= file.length) {
    const size = view.getUint32(at);
    const type = new TextDecoder().decode(file.subarray(at + 4, at + 8));
    const body = file.subarray(at + 8, at + 8 + size);
    if (type === "IHDR") {
      if (body[8] !== 8 || body[9] !== 4) return undefined;
      side = new DataView(body.buffer, body.byteOffset).getUint32(0);
    }
    if (type === "IDAT") data.push(body);
    at += 12 + size;
  }
  const rows = inflateSync(Buffer.concat(data));
  const pixels = new Uint8Array(side * side * 2);
  for (let y = 0; y < side; y++) {
    const start = y * (side * 2 + 1);
    if (rows[start] !== 0) return undefined;
    pixels.set(rows.subarray(start + 1, start + 1 + side * 2), y * side * 2);
  }
  return { side, pixels };
}
