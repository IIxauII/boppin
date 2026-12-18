// Imports name their .ts files and reach only files Node can run as they are, so `node` runs
// write-marks.ts with nothing built.
import { ASSET_INFO, xcodeJson } from "@boppin/look/asset-catalog";
import { CATALOG } from "../src/catalog.ts";
import { MARKS, type Mark } from "../src/marks.ts";

export const IOS_ASSETS = new URL("../../../ios/App/Assets.xcassets/", import.meta.url);

/** The folder of image sets in IOS_ASSETS that holds the marks, and the image's name before each music app's. */
export const MARKS_FOLDER = "MusicApps";

// A mark in the ink is a template: the boppin app tints it as it tints its text, in either appearance.
const INK = "#000";

function svg(fill: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${fill}">${body}</svg>\n`;
}

function imageSet(id: string, mark: Mark): Map<string, string> {
  const files = new Map<string, string>();
  const images: object[] = [];
  const properties: Record<string, unknown> = { "preserves-vector-representation": true };
  if (mark.shades === undefined) {
    const ink = mark.fill === "currentColor";
    files.set(`${id}.svg`, svg(ink ? INK : mark.fill, mark.body));
    images.push({ filename: `${id}.svg`, idiom: "universal" });
    if (ink) properties["template-rendering-intent"] = "template";
  } else {
    files.set(`${id}.svg`, svg(mark.shades.light, mark.body));
    files.set(`${id}-dark.svg`, svg(mark.shades.dark, mark.body));
    images.push(
      { filename: `${id}.svg`, idiom: "universal" },
      {
        appearances: [{ appearance: "luminosity", value: "dark" }],
        filename: `${id}-dark.svg`,
        idiom: "universal",
      },
    );
  }
  files.set("Contents.json", xcodeJson({ images, info: ASSET_INFO, properties }));
  return files;
}

/** Every file of the marks' folder, by its path in IOS_ASSETS. */
export function iosMarkFiles(): Map<string, string> {
  const files = new Map<string, string>([
    [`${MARKS_FOLDER}/Contents.json`, xcodeJson({ info: ASSET_INFO, properties: { "provides-namespace": true } })],
  ]);
  for (const { id } of CATALOG) {
    for (const [name, content] of imageSet(id, MARKS[id])) files.set(`${MARKS_FOLDER}/${id}.imageset/${name}`, content);
  }
  return files;
}
