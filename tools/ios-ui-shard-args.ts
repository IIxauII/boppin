import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { onlyTestingArgs } from "./ios-ui-shards.ts";

const [raw] = process.argv.slice(2);
if (raw === undefined || !/^[0-9]+$/u.test(raw)) {
  console.error("usage: node tools/ios-ui-shard-args.ts <shard>");
  process.exit(2);
}

const screensTests = readFileSync(fileURLToPath(new URL("../ios/UITests/ScreensTests.swift", import.meta.url)), "utf8");
for (const arg of onlyTestingArgs(Number(raw), screensTests)) {
  console.log(arg);
}
