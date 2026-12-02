// usage: mise run //libs/catalog:ios-marks
// Writes the marks' folder anew, so a music app gone from the Catalog leaves no image set behind.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { IOS_ASSETS, iosMarkFiles, MARKS_FOLDER } from "./ios-marks.ts";

rmSync(new URL(MARKS_FOLDER, IOS_ASSETS), { recursive: true, force: true });
for (const [path, content] of iosMarkFiles()) {
  const file = new URL(path, IOS_ASSETS);
  mkdirSync(new URL(".", file), { recursive: true });
  writeFileSync(file, content);
}
console.log(`Wrote ${new URL(MARKS_FOLDER, IOS_ASSETS).pathname}`);
