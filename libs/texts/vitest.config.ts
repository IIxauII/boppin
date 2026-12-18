import { defineConfig } from "vitest/config";

// Without a config here, vitest takes the first one in a parent folder, even one of a checkout this one is nested in.
export default defineConfig({
  test: {
    // Istanbul, as in the Worker, so the folders' numbers compare.
    coverage: { provider: "istanbul", include: ["generate.ts", "src/**"], reporter: ["text", "html"] },
  },
});
