// usage: node tools/stand-in/main.ts <port> [country]
// Serves every library's saved answers (libs/*/answers/saved) until stopped, logging each request.
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startStandIn } from "./stand-in.ts";

const [port, country] = process.argv.slice(2);
if (port === undefined) {
  console.error("usage: node tools/stand-in/main.ts <port> [country]");
  process.exit(2);
}

const libs = fileURLToPath(new URL("../../libs/", import.meta.url));
const answers = (await readdir(libs, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => join(libs, entry.name, "answers", "saved"));
const existing = (
  await Promise.all(answers.map(async (folder) => ((await readdir(folder).catch(() => undefined)) ? folder : undefined)))
).filter((folder) => folder !== undefined);

const standIn = await startStandIn({ answers: existing, country, port: Number(port), log: (line) => console.log(line) });
console.log(`Stand-in serving ${existing.join(", ")} at ${standIn.url}`);
