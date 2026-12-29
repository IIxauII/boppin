import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations("./migrations");
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        // The runtime builds whatever class the main module exports as `Line`, so only a main of the tests' own can hand it their fetcher.
        main: "./test/worker.ts",
        miniflare: {
          bindings: { TEST_MIGRATIONS: migrations, TEST_SECRET: "test-secret-value" },
          // Neither `SELF` nor `exports.default` passes through the static files, so only this binding answers them with `_headers` applied.
          assets: { directory: "../website/public", binding: "TEST_ASSETS" },
        },
      }),
    ],
    test: {
      // Pool workers stay warm so D1 migrations and the Worker entrypoint run once per worker; resetBops isolates state.
      isolate: false,
      globalSetup: ["../website/build/browser-scripts.ts"],
      setupFiles: ["./test/setup.ts"],
      // Istanbul, since the Workers runtime can't report V8's own coverage.
      coverage: { provider: "istanbul" as const, include: ["src/**"], allowExternal: true, reporter: ["text", "html"] },
    },
  };
});
