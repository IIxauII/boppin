import { defineConfig } from "vitest/config";

// Without a config here, vitest takes the first one in a parent folder, such as a checkout this one is nested in.
export default defineConfig({
  test: {
    globalSetup: "./build/browser-scripts.ts",
    // Istanbul, as in the Worker, so the folders' numbers compare.
    coverage: {
      provider: "istanbul",
      include: ["src/**"],
      exclude: ["src/browser/**", "src/built-scripts.ts"],
      reporter: ["text", "html"],
    },
  },
});
