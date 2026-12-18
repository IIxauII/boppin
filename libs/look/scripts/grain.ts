// The paper grain's tile for the boppin apps, drawn as boppin.de's browser draws its SVG filter: SVG 1.1's
// reference code for feTurbulence (https://www.w3.org/TR/SVG11/filters.html#feTurbulenceElement), fractal noise,
// stitched so the tile repeats with no seam. A browser stitches the filter's region, a little wider than the
// tile, so its tile shows a seam no one sees; this one has none.
import { GRAIN } from "../src/look.ts";
import { pngImage, type PngImage } from "./png.ts";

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

function at<T>(all: readonly T[], index: number): T {
  const one = all[index];
  if (one === undefined) throw new RangeError(`nothing at ${index} of ${all.length}`);
  return one;
}

interface Lattice {
  readonly selector: readonly number[];
  readonly gradient: ReadonlyArray<readonly [number, number]>;
}

// Channel 0, red, alone: the grain's colour matrix reads no other, though the others take their turn of the seed.
// The seed is feTurbulence's default, 0, which the reference code starts from as 1.
function lattice(): Lattice {
  let seed = 1;
  const gradient: [number, number][] = [];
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
      if (k === 0) gradient.push([x / s, y / s]);
    }
  }
  for (let i = B_SIZE - 1; i > 0; i--) {
    const k = at(selector, i);
    seed = random(seed);
    const j = seed % B_SIZE;
    selector[i] = at(selector, j);
    selector[j] = k;
  }
  for (let i = 0; i < B_SIZE + 2; i++) {
    selector[B_SIZE + i] = at(selector, i);
    gradient[B_SIZE + i] = at(gradient, i);
  }
  return { selector, gradient };
}

interface Stitch {
  readonly width: number;
  readonly height: number;
  readonly wrapX: number;
  readonly wrapY: number;
}

const sCurve = (t: number) => t * t * (3 - 2 * t);
const lerp = (t: number, a: number, b: number) => a + t * (b - a);

function noise2({ selector, gradient }: Lattice, x: number, y: number, stitch: Stitch): number {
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
  const i = at(selector, bx0);
  const j = at(selector, bx1);
  const q = (index: number) => at(gradient, at(selector, index));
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

/** The tile in grey and opacity: the ink at strength × noise − strength / offsetDivisor. */
export function grainTile(mode: "light" | "dark"): PngImage {
  const { tile, baseFrequency, octaves, lightStrength, darkStrength, offsetDivisor } = GRAIN.values;
  const side = tile.value;
  const strength = (mode === "light" ? lightStrength : darkStrength).value;
  const offset = strength / offsetDivisor.value;
  const ink = GRAIN.ink[mode];
  const noise = grainNoise(side, baseFrequency.value, octaves.value);
  const pixels = new Uint8Array(side * side * 2);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const index = (y * side + x) * 2;
      pixels[index] = ink.r;
      pixels[index + 1] = Math.round(Math.min(1, Math.max(0, strength * noise(x, y) - offset)) * 255);
    }
  }
  return pngImage(pixels, side, side, 2);
}
