import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations("./migrations");
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        // The runtime builds whatever class the main module exports as `Line`: the tests' one hands its lines the tests' fetcher, lists and secrets.
        main: "./test/worker.ts",
        // TEST_SECRET is set like a Worker secret, for a test finder that reads one: no real finder does.
        // TEST_ASSETS reaches the static files as boppin.de answers them, `_headers` applied: neither `SELF` nor `exports.default` passes through them, and the Worker itself has no binding to them.
        miniflare: {
          bindings: { TEST_MIGRATIONS: migrations, TEST_SECRET: "test-secret-value" },
          assets: { directory: "../website/public", binding: "TEST_ASSETS" },
        },
      }),
    ],
    test: {
      setupFiles: ["./test/setup.ts"],
      // Off unless `--coverage` asks. Istanbul, since the Workers runtime can't report V8's own coverage.
      // `allowExternal` counts the website's and the libraries' `src/` too: the Worker ships them, and its tests run them.
      coverage: { provider: "istanbul" as const, include: ["src/**"], allowExternal: true, reporter: ["text", "html"] },
    },
  };
});
