import { expect, it } from "vitest";
import { encodePng, holdsImage, pngImage } from "../scripts/png.ts";

for (const channels of [2, 3, 4] as const) {
  it(`finds in a PNG of ${channels} channels the image it was written from, and no other`, () => {
    const pixels = Uint8Array.from({ length: 3 * 2 * channels }, (_, index) => index * 7);
    const image = pngImage(pixels, 3, 2, channels);
    const file = encodePng(image);
    const turned = pngImage(pixels, 2, 3, channels);
    const changed = pngImage(
      pixels.map((byte, index) => (index === 4 ? byte + 1 : byte)),
      3,
      2,
      channels,
    );
    expect([image, turned, changed].map((other) => holdsImage(file, other))).toEqual([true, false, false]);
    expect(holdsImage(new TextEncoder().encode("no picture"), image)).toBe(false);
  });
}
