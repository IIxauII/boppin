// Imports name their .ts files and reach only files Node can run as they are, so `node` runs write.ts with
// nothing built.
import { ASSET_INFO, xcodeJson } from "./asset-catalog.ts";
import { grainTile } from "./grain.ts";
import { GRAIN_DRAWABLE, KOTLIN_LOOK, kotlinLook } from "./kotlin.ts";
import type { PngImage } from "./png.ts";
import { GRAIN_IMAGE_SET, SWIFT_LOOK, swiftLook } from "./swift.ts";
import { WEBSITE_LOOK, websiteLook } from "./website.ts";

const GRAIN_FILE = "paper-grain";

/** Every file the look is written into, by its path from the repo's root: text, or a picture. */
export function lookFiles(): Map<string, string | PngImage> {
  const light = grainTile("light");
  const dark = grainTile("dark");
  const imageSet = `ios/App/Assets.xcassets/${GRAIN_IMAGE_SET}.imageset`;
  return new Map<string, string | PngImage>([
    [WEBSITE_LOOK, websiteLook()],
    [SWIFT_LOOK, swiftLook()],
    [KOTLIN_LOOK, kotlinLook()],
    [
      `${imageSet}/Contents.json`,
      xcodeJson({
        images: [
          { filename: `${GRAIN_FILE}.png`, idiom: "universal" },
          {
            appearances: [{ appearance: "luminosity", value: "dark" }],
            filename: `${GRAIN_FILE}-dark.png`,
            idiom: "universal",
          },
        ],
        info: ASSET_INFO,
      }),
    ],
    [`${imageSet}/${GRAIN_FILE}.png`, light],
    [`${imageSet}/${GRAIN_FILE}-dark.png`, dark],
    // In drawable/, which Android reads as 160 dpi: one pixel of the tile is one dp, as one is one point on iOS.
    [`android/app/src/main/res/drawable/${GRAIN_DRAWABLE}.png`, light],
    [`android/app/src/main/res/drawable-night/${GRAIN_DRAWABLE}.png`, dark],
  ]);
}
