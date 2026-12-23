import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { ANDROID_RES, androidMarkFiles, androidMarksOnDisk } from "./android-marks.ts";
import { IOS_ASSETS, iosMarkFiles, MARKS_FOLDER } from "./ios-marks.ts";
import { linkHostFiles, REPO } from "./link-hosts.ts";
import { safariManifests } from "./safari-manifests.ts";

function writeAll(root: URL, files: ReadonlyMap<string, string>): void {
  for (const [path, content] of files) {
    const file = new URL(path, root);
    mkdirSync(new URL(".", file), { recursive: true });
    writeFileSync(file, content);
  }
}

rmSync(new URL(MARKS_FOLDER, IOS_ASSETS), { recursive: true, force: true });
writeAll(IOS_ASSETS, iosMarkFiles());
console.log(`Wrote ${new URL(MARKS_FOLDER, IOS_ASSETS).pathname}`);

for (const path of androidMarksOnDisk()) rmSync(new URL(path, ANDROID_RES));
writeAll(ANDROID_RES, androidMarkFiles());
console.log(`Wrote ${ANDROID_RES.pathname}drawable*/music_app_*.xml`);

for (const files of [linkHostFiles(), safariManifests()]) {
  writeAll(REPO, files);
  for (const path of files.keys()) console.log(`Wrote ${path}`);
}
