import { defineConfig } from "vitest/config";

// Without a config of its own, vitest takes the first one it finds in a parent folder, such as
// the Worker's settings in a checkout this one is nested in.
export default defineConfig({
  test: {
    // Off unless `--coverage` asks. Istanbul, as in the Worker, so the folders' numbers compare.
    coverage: {
      provider: "istanbul",
      include: ["*.ts", "live-browser/**", "compare/**", "listing/**", "stand-in/**"],
      reporter: ["text", "html"],
    },
  },
});
