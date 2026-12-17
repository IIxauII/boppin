// usage: mise run //libs/look:write
import { mkdirSync, writeFileSync } from "node:fs";
import { REPO } from "./common.ts";
import { lookFiles } from "./files.ts";
import { encodePng } from "./png.ts";

for (const [path, content] of lookFiles()) {
  const file = new URL(path, REPO);
  mkdirSync(new URL(".", file), { recursive: true });
  writeFileSync(file, typeof content === "string" ? content : encodePng(content));
  console.log(`Wrote ${path}`);
}
