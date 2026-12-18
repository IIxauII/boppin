import type { BrowserContext, Page } from "@playwright/test";

// CSS animations and the clipboard keep to real time, also once the clock is stopped.
export const installClock = (context: BrowserContext) => context.clock.install();
export const stopClock = (page: Page) => page.clock.pauseAt(Date.now() + 1000);
export async function runClockTo(page: Page, ms: number) {
  await page.clock.runFor(ms - (await page.evaluate(() => performance.now())));
}

export async function runOn(page: Page, ms: number) {
  await page.clock.runFor(ms);
  // A call or a post the page sent takes a moment of real time to be counted.
  await page.waitForTimeout(200);
}
