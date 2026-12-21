import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "checks",
  globalSetup: "./build/browser-scripts.ts",
  // Not *.test.ts or *.spec.ts: vitest takes those for its own.
  testMatch: "*.checks.ts",
  outputDir: "checks/results",
  fullyParallel: true,
  // A retry would hide a check that fails only sometimes.
  retries: 0,
  forbidOnly: (process.env.CI ?? "") !== "",
  reporter:
    (process.env.GITHUB_ACTIONS ?? "") === ""
      ? [["list", { printSteps: true }]]
      : [["list", { printSteps: true }], ["github"]],
  expect: { timeout: 10_000, toPass: { timeout: 10_000 } },
  use: { trace: { mode: "retain-on-failure", screenshots: false }, screenshot: "only-on-failure" },
});
