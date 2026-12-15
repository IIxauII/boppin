import { expect, it } from "vitest";
import { GRAIN } from "../src/look.ts";
import { grainNoise, grainPixels, png, pngPixels } from "../scripts/grain.ts";

const side = GRAIN.values.tile.value as number;
const noise = grainNoise(side, GRAIN.values.baseFrequency.value as number, GRAIN.values.octaves.value as number);

it("draws a tile that repeats with no seam", () => {
  for (let at = 0; at < side; at++) {
    expect(noise(side, at)).toBeCloseTo(noise(0, at), 12);
    expect(noise(at, side)).toBeCloseTo(noise(at, 0), 12);
  }
});

it("draws a faint grain, in the ink of each appearance", () => {
  for (const mode of ["light", "dark"] as const) {
    const pixels = grainPixels(mode);
    const opacities = pixels.filter((_, index) => index % 2 === 1);
    const mean = opacities.reduce((sum, each) => sum + each, 0) / opacities.length / 255;
    expect(mean).toBeGreaterThan(0.005);
    expect(mean).toBeLessThan(0.06);
    expect(pixels[0]).toBe(mode === "light" ? 0 : 255);
  }
});

it("reads back the pixels a PNG was written with", () => {
  const pixels = grainPixels("light");
  expect(pngPixels(png(side, pixels))).toEqual({ side, pixels });
});
