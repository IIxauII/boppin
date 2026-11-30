import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-pool-workers";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations("./migrations");
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        // The runtime builds whatever class the main module exports as `Line`: the tests' one hands its lines the tests' fetcher, lists and secrets.
        main: "./test/worker.ts",
        // The bundled local runtime lags behind production; pin the newest date it supports.
        // TEST_SECRET is set like a Worker secret, for a test finder that reads one: no real finder does.
        miniflare: { compatibilityDate: "2026-08-22", bindings: { TEST_MIGRATIONS: migrations, TEST_SECRET: "test-secret-value" } },
      }),
    ],
    test: {
      setupFiles: ["./test/setup.ts"],
      // Agent worktrees under .claude/ hold other branches' copies of the tests.
      exclude: [...configDefaults.exclude, ".claude/**"],
    },
  };
});
