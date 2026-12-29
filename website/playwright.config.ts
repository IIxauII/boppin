import { defineConfig } from "@playwright/test";

const ci = (process.env.CI ?? "") !== "";

export default defineConfig({
  testDir: "checks",
  globalSetup: "./build/browser-scripts.ts",
  // Not *.test.ts or *.spec.ts: vitest takes those for its own.
  testMatch: "*.checks.ts",
  outputDir: "checks/results",
  fullyParallel: true,
  // Playwright defaults to half the cores; the checks wait on timers and routes, so one per core stays clean on CI.
  ...(ci ? { workers: "100%" } : {}),
  // A retry would hide a check that fails only sometimes.
  retries: 0,
  forbidOnly: ci,
  reporter:
    (process.env.GITHUB_ACTIONS ?? "") === ""
      ? [["list", { printSteps: true }]]
      : [["list", { printSteps: true }], ["github"]],
  expect: { timeout: 10_000, toPass: { timeout: 10_000 } },
  use: { trace: { mode: "retain-on-failure", screenshots: false }, screenshot: "only-on-failure" },
});
