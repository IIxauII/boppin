import { defineConfig } from "vitest/config";

// Without this file, vitest takes the first config in a parent folder, as in a checkout nested in another.
export default defineConfig({
  test: {
    // Istanbul, as in the Worker, so the folders' numbers compare.
    coverage: {
      provider: "istanbul",
      include: ["*.ts", "live-browser/**", "compare/**", "compare-pages/**", "listing/**", "stand-in/**"],
      reporter: ["text", "html"],
    },
  },
});
