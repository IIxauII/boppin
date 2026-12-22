import { buildSync } from "esbuild";
import { fileURLToPath } from "node:url";

export const REPO = new URL("../../../", import.meta.url);
export const PLAINLY_NO_SONG = "ios/SafariExtension/plainly-no-song.js";

/** A content script can't import, so the paste library's reading reaches it as one file with one global. */
export function plainlyNoSongScript(): string {
  const { outputFiles } = buildSync({
    absWorkingDir: fileURLToPath(new URL("..", import.meta.url)),
    entryPoints: ["src/plainly-no-song.ts"],
    banner: {
      js: "// Written by `mise run //libs/catalog:marks` from libs/paste/src/plainly-no-song.ts: a change goes there.",
    },
    bundle: true,
    format: "iife",
    globalName: "boppinPaste",
    target: "es2023",
    write: false,
  });
  return outputFiles[0]?.text ?? "";
}
