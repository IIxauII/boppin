// The sizes Apple asks for: https://developer.apple.com/documentation/safariservices/creating-a-safari-web-extension
const SIZES = [48, 64, 96, 128, 256, 512];

/** Each icon's file in the Safari extension, by its side in pixels. */
export const SAFARI_ICONS: ReadonlyMap<number, string> = new Map(
  SIZES.map((size) => [size, `images/icon-${size}.png`]),
);
