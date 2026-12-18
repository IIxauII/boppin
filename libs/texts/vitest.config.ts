import { defineConfig } from "vitest/config";

// Without a config of its own, vitest takes the first one it finds in a parent folder.
export default defineConfig({
  test: {
    // Istanbul, as in the Worker, so the folders' numbers compare.
    coverage: { provider: "istanbul", include: ["generate.ts", "src/**"], reporter: ["text", "html"] },
  },
});
