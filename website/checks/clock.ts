import type { BrowserContext, Page } from "@playwright/test";

// A clock the check moves by hand, so a wait of the page's script is exact and takes no real time:
// `installClock` before the page loads, `stopClock` once it has, and from then on the page's timers
// and frames run only in `page.clock.runFor`. CSS animations and the clipboard keep to real time.
export const installClock = (context: BrowserContext) => context.clock.install();
export const stopClock = (page: Page) => page.clock.pauseAt(Date.now() + 1000);
/** Runs a stopped clock on until the page has been open for `ms`, as its script counts it. */
export async function runClockTo(page: Page, ms: number) {
  await page.clock.runFor(ms - (await page.evaluate(() => performance.now())));
}

/**
 * For a check that nothing more is sent: the page's script runs on for `ms` of its clock, and a call
 * or a post it sent in that time has a moment of real time to be counted.
 */
export async function runOn(page: Page, ms: number) {
  await page.clock.runFor(ms);
  await page.waitForTimeout(200);
}
