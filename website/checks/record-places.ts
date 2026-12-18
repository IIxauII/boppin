import type { Page } from "@playwright/test";
import { boxes, whenStill } from "./pages";

export type Box = { left: number; top: number; width: number; middle: number };

/** Where the record, the wordmark and the Settings button are, once they stand still. */
export async function places(page: Page) {
  await whenStill(page);
  return {
    ...(await boxes(page, { record: ".deck", wordmark: ".hero .wordmark", settingsButton: ".settings-button" })),
    window: await page.evaluate(() => innerWidth),
  };
}
