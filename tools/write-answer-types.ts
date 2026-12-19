import { writeFileSync } from "node:fs";
import { registerHooks } from "node:module";

const LIBRARIES = new URL("../libs/", import.meta.url).href;

// The libraries import their own files without an extension, which Node alone can't find.
registerHooks({
  resolve: (specifier, { parentURL }: { readonly parentURL?: string | undefined }, nextResolve) =>
    nextResolve(
      parentURL?.startsWith(LIBRARIES) === true && /^\.{1,2}\/[^.]+$/u.test(specifier) ? `${specifier}.ts` : specifier,
    ),
});

const { answerTypeFiles } = await import("./answer-types.ts");
for (const [path, types] of await answerTypeFiles()) {
  writeFileSync(new URL(`../${path}`, import.meta.url), types);
  console.log(`Wrote ${path}`);
}
