// PROTOTYPE for #483: bundles each browser entry, once as text for the page and once as a hashed static file.
//   node website/build/browser.ts [inside|files]
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

const SENT = process.argv[2] ?? "inside";
const SUGGESTIONS = process.env.SUGGESTIONS ?? "plain";
const at = (path: string) => new URL(`../${path}`, import.meta.url).pathname;
const ENTRIES = { landing: "landing", landingHead: "landing-head", bopPage: "bop-page", bopPageHead: "bop-page-head" };

rmSync(at("public/built"), { recursive: true, force: true });
mkdirSync(at("public/built"), { recursive: true });

// The prototype's switch, written first: the browser's own bundle reads it through src/suggestions.ts.
writeFileSync(at("src/rows-as.ts"), `export const ROWS = ${JSON.stringify(SUGGESTIONS === "plain" ? "html" : "json")} as "html" | "json";\n`);

const built: Record<string, { source: string; file: string }> = {};
for (const [name, entry] of Object.entries(ENTRIES)) {
  const { outputFiles, metafile } = await build({
    entryPoints: [at(`src/browser/${entry}.ts`)],
    bundle: true,
    minify: true,
    format: "iife",
    target: "es2020",
    // One component file for both sides: the server takes hono/jsx by tsconfig.json, the browser hono/jsx/dom.
    tsconfigRaw: { compilerOptions: { jsx: "react-jsx", jsxImportSource: "hono/jsx/dom" } },
    plugins: [
      {
        name: "suggestions-variant",
        setup({ onResolve }) {
          if (SUGGESTIONS !== "plain")
            onResolve({ filter: /^\.\/suggestions$/ }, ({ importer }) => importer !== at("src/browser/landing.ts") ? null : ({ path: at(`src/browser/suggestions-${SUGGESTIONS}.tsx`) }));
        },
      },
    ],
    write: false,
    metafile: true,
  });
  const source = (outputFiles[0]?.text ?? "").trim();
  const hash = createHash("sha256").update(source).digest("base64url").slice(0, 10);
  const file = `/built/${entry}-${hash}.js`;
  built[name] = { source, file };
  writeFileSync(at(`public${file}`), source);
  const parts = Object.values(metafile.outputs)[0]?.inputs ?? {};
  console.log(entry, source.length, "bytes,", gzipSync(source).length, "gzipped");
  if (process.env.PARTS)
    for (const [path, { bytesInOutput }] of Object.entries(parts).toSorted((a, b) => b[1].bytesInOutput - a[1].bytesInOutput))
      if (bytesInOutput > 0) console.log("   ", bytesInOutput, path);
}

writeFileSync(
  at("src/built.ts"),
  `// Written by website/build/browser.ts, never by hand.
export interface BuiltScript {
  readonly source: string;
  readonly file: string;
}
export const SENT = ${JSON.stringify(SENT)} as "inside" | "files";
export const BUILT = ${JSON.stringify(built, null, 2)} as const satisfies Record<string, BuiltScript>;
`,
);
