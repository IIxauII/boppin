// Node runs write.ts with nothing built, so every import names its .ts file and reaches only files Node can run as is.
import { ASSET_INFO, xcodeJson } from "./asset-catalog.ts";
import { grainTile } from "./grain.ts";
import { GRAIN_DRAWABLE, KOTLIN_LOOK, kotlinLook } from "./kotlin.ts";
import type { PngImage } from "./png.ts";
import { SAFARI_EXTENSION_LOOK, safariExtensionLook } from "./safari-extension.ts";
import { GRAIN_IMAGE_SET, SWIFT_LOOK, swiftLook } from "./swift.ts";
import { WEBSITE_LOOK, websiteLook } from "./website.ts";

const GRAIN_FILE = "paper-grain";

export function lookFiles(): Map<string, string | PngImage> {
  const light = grainTile("light");
  const dark = grainTile("dark");
  const imageSet = `ios/App/Assets.xcassets/${GRAIN_IMAGE_SET}.imageset`;
  return new Map<string, string | PngImage>([
    [WEBSITE_LOOK, websiteLook()],
    [SWIFT_LOOK, swiftLook()],
    [KOTLIN_LOOK, kotlinLook()],
    [SAFARI_EXTENSION_LOOK, safariExtensionLook()],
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
    // Android reads drawable/ as 160 dpi, so one pixel of the tile is one dp.
    [`android/app/src/main/res/drawable/${GRAIN_DRAWABLE}.png`, light],
    [`android/app/src/main/res/drawable-night/${GRAIN_DRAWABLE}.png`, dark],
  ]);
}
