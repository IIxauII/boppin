import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "checks",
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
  // Playwright rewrites every file a check imports. The bundle of render.ts has to load as esbuild wrote it (checks/pages.ts says why).
  build: { external: ["**/page-checks-*/render.mjs"] },
  // Far longer than a slow runner needs.
  expect: { timeout: 10_000, toPass: { timeout: 10_000 } },
  use: { trace: { mode: "retain-on-failure", screenshots: false }, screenshot: "only-on-failure" },
});
