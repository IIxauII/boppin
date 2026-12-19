import { defineConfig, mergeConfig } from "vitest/config";
import worker from "../../vitest.config.ts";

export default defineConfig(async () =>
  mergeConfig(await worker({ command: "serve", mode: "test" }), {
    test: { include: ["test/compare-pages/answers.ts"] },
  }),
);
