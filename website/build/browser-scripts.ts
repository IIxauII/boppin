import { readFile, rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const ENTRIES = { landing: "landing", landingHead: "landing-head", bopPage: "bop-page", bopPageHead: "bop-page-head" };
const BUILT = path("../src/built-scripts.ts");

function path(fromHere: string): string {
  return fileURLToPath(new URL(fromHere, import.meta.url));
}

async function minified(entry: string): Promise<string> {
  const { outputFiles } = await build({
    entryPoints: [path(`../src/browser/${entry}.ts`)],
    bundle: true,
    minify: true,
    format: "iife",
    // The syntax of Safari 12.1, as an older browser would run none of a script with newer syntax in it.
    target: "es2019",
    write: false,
    logLevel: "warning",
  });
  return outputFiles.map(({ text }: { readonly text: string }) => text.trim()).join("");
}

/** Also vitest's and Playwright's global setup, so no test reads a stale script. */
export default async function buildBrowserScripts(): Promise<void> {
  const scripts = await Promise.all(
    Object.entries(ENTRIES).map(async ([name, entry]: readonly [string, string]) => [name, await minified(entry)]),
  );
  const built = `// Written by website/build/ from src/browser/, never by hand.
export const SCRIPTS: Readonly<Record<${Object.keys(ENTRIES)
    .map((name) => JSON.stringify(name))
    .join(" | ")}, string>> = ${JSON.stringify(Object.fromEntries(scripts), null, 2)};
`;
  // Unwritten when nothing changed, as `wrangler dev` builds again on each write under src/.
  if ((await readFile(BUILT, "utf8").catch(() => null)) === built) return;
  // By rename, as `mise run check` runs several builds beside each other, and one's reader may be at it.
  const own = `${BUILT}.${process.pid}`;
  await writeFile(own, built);
  await rename(own, BUILT);
}
