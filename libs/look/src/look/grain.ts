import { black, count, length, number, white, type Colour, type Value } from "../values.ts";

/**
 * The paper grain behind every page and screen: SVG's feTurbulence, fractal noise, stitched into a square tile.
 * Each pixel is the ink at an opacity of strength × the noise's red − strength / offsetDivisor. The script draws
 * the tile for the boppin apps.
 */
export const GRAIN = {
  ink: { about: "The grain's ink.", light: black(1), dark: white(1) } satisfies Colour,
  values: {
    tile: length("The tile's side.", 220),
    baseFrequency: number("The noise's base frequency.", 0.9),
    octaves: count("The noise's octaves.", 3),
    lightStrength: number("The grain's strength in light.", 0.2),
    darkStrength: number("The grain's strength in dark.", 0.16),
    offsetDivisor: number(
      "The grain's offset is the strength over this: taken off each pixel's opacity, it leaves the fainter ones clear.",
      3,
    ),
  } satisfies Record<string, Value>,
};
