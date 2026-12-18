// usage: node tools/stand-in/main.ts <port> [country]
// Serves every library's saved answers (libs/*/answers/saved), and its hand-written ones (libs/*/answers/by-hand)
// to a paste that names one, until stopped, logging each request.
import type { Dirent } from "node:fs";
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
const libraries = (await readdir(libs, { withFileTypes: true })).filter((entry: Readonly<Dirent>) =>
  entry.isDirectory(),
);
const existing = async (kind: string) =>
  (
    await Promise.all(
      libraries.map(async (entry: Readonly<Dirent>) => {
        const folder = join(libs, entry.name, "answers", kind);
        return (await readdir(folder).catch(() => null)) === null ? undefined : folder;
      }),
    )
  ).filter((folder) => folder !== undefined);
const answers = await existing("saved");
const namedOnly = await existing("by-hand");

const standIn = await startStandIn({
  answers,
  namedOnly,
  country,
  port: Number(port),
  log: (line) => {
    console.log(line);
  },
});
console.log(`Stand-in serving ${answers.join(", ")}, and ${namedOnly.join(", ")} when named, at ${standIn.url}`);
