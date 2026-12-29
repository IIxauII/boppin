import { expect, it } from "vitest";
import { encodePng, holdsImage, pngImage } from "../scripts/png.ts";

for (const channels of [2, 3, 4] as const) {
  it(`finds in a PNG of ${channels} channels the image it was written from, and no other`, () => {
    const pixels = Uint8Array.from({ length: 3 * 2 * channels }, (_, index) => index * 7);
    const image = pngImage(pixels, 3, 2, channels);
    const file = encodePng(image);
    const turned = pngImage(pixels, 2, 3, channels);
    const oneByteOff = Uint8Array.from(pixels);
    oneByteOff[4]! += 1;
    const changed = pngImage(oneByteOff, 3, 2, channels);
    expect([image, turned, changed].map((other) => holdsImage(file, other))).toEqual([true, false, false]);
    expect(holdsImage(new TextEncoder().encode("no picture"), image)).toBe(false);
    expect(holdsImage(file.subarray(0, file.length - 1), image)).toBe(false);
    expect(holdsImage(file.subarray(0, 12), image)).toBe(false);
    const inflated = Uint8Array.from(file);
    new DataView(inflated.buffer).setUint32(8, 0xffffffff);
    expect(holdsImage(inflated, image)).toBe(false);
  });
}
