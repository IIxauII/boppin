// usage: mise run //libs/catalog:marks
// Writes the marks anew, so a music app gone from the Catalog leaves no mark behind in either boppin app.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { ANDROID_RES, androidMarkFiles, isAndroidMark } from "./android-marks.ts";
import { IOS_ASSETS, iosMarkFiles, MARKS_FOLDER } from "./ios-marks.ts";

function writeAll(root: URL, files: Map<string, string>): void {
  for (const [path, content] of files) {
    const file = new URL(path, root);
    mkdirSync(new URL(".", file), { recursive: true });
    writeFileSync(file, content);
  }
}

rmSync(new URL(MARKS_FOLDER, IOS_ASSETS), { recursive: true, force: true });
writeAll(IOS_ASSETS, iosMarkFiles());
console.log(`Wrote ${new URL(MARKS_FOLDER, IOS_ASSETS).pathname}`);

for (const folder of readdirSync(ANDROID_RES, { withFileTypes: true })) {
  if (!folder.isDirectory() || !folder.name.startsWith("drawable")) continue;
  for (const name of readdirSync(new URL(`${folder.name}/`, ANDROID_RES)).filter(isAndroidMark)) {
    rmSync(new URL(`${folder.name}/${name}`, ANDROID_RES));
  }
}
writeAll(ANDROID_RES, androidMarkFiles());
console.log(`Wrote ${ANDROID_RES.pathname}drawable*/music_app_*.xml`);
