import type { Page } from "@playwright/test";
import { boxes, whenStill } from "./drawn";

export type Box = { readonly left: number; readonly top: number; readonly width: number; readonly middle: number };

/** Where the record, the wordmark and the Settings button are, once they stand still. */
export async function recordPlaces(page: Page) {
  await whenStill(page);
  return {
    ...(await boxes(page, { record: ".deck", wordmark: ".hero .wordmark", settingsButton: ".settings-button" })),
    window: await page.evaluate(() => innerWidth),
  };
}
