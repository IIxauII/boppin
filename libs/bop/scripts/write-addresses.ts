// usage: mise run //libs/bop:addresses
import { readFileSync, writeFileSync } from "node:fs";
import { addressFiles, ANDROID_MANIFEST } from "./boppin-link-addresses.ts";

for (const [file, content] of addressFiles(readFileSync(ANDROID_MANIFEST, "utf8"))) {
  writeFileSync(file, content);
  console.log(`Wrote ${file.pathname}`);
}
