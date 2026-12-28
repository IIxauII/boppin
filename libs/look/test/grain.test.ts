import { expect, it } from "vitest";
import { GRAIN } from "../src/look.ts";
import { grainNoise, grainTile } from "../scripts/grain.ts";

const side = GRAIN.values.tile.value;
const noise = grainNoise(side, GRAIN.values.baseFrequency.value, GRAIN.values.octaves.value);

it("draws a tile that repeats with no seam", () => {
  for (let at = 0; at < side; at++) {
    expect(noise(side, at)).toBeCloseTo(noise(0, at), 12);
    expect(noise(at, side)).toBeCloseTo(noise(at, 0), 12);
  }
});

it("draws a faint grain, in the ink of each appearance", () => {
  for (const [mode, ink] of [
    ["light", 0],
    ["dark", 255],
  ] as const) {
    const pixels = grainTile(mode).rows.filter((_, index) => index % (side * 2 + 1) !== 0);
    const opacities = pixels.filter((_, index) => index % 2 === 1);
    const mean = opacities.reduce((sum, each) => sum + each, 0) / opacities.length / 255;
    expect(mean).toBeGreaterThan(0.005);
    expect(mean).toBeLessThan(0.06);
    expect(pixels[0]).toBe(ink);
  }
});

it("keeps a non-zero tileable frequency when side * baseFrequency is below 1", () => {
  const lowFrequency = grainNoise(10, 0.05, 1);
  const values = Array.from({ length: 10 }, (_, x) => lowFrequency(x, 3));
  expect(lowFrequency(10, 3)).toBeCloseTo(lowFrequency(0, 3), 12);
  expect(new Set(values).size).toBeGreaterThan(1);
});
