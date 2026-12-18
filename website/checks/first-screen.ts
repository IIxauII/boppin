import { expect, type Page } from "@playwright/test";
import { boxes } from "./drawn";
import type { Screen } from "./screens";

export const PHONE_SIDEWAYS: Screen = {
  name: "a phone held sideways",
  viewport: { width: 844, height: 390 },
  touch: true,
};

/** Where each part of the first screen is drawn, down the window, and what has the focus. */
export const places = async (page: Page) => ({
  ...(await boxes(page, {
    field: ".field",
    record: ".deck",
    wordmark: ".hero .wordmark",
    settingsButton: ".settings-button",
  })),
  ...(await page.evaluate(() => ({
    height: innerHeight,
    scrolled: Math.round(scrollY),
    focused: document.activeElement === document.querySelector("#url"),
  }))),
});

/** Once the box and the wordmark have finished moving, which their transitions do in real time. */
export async function settled(page: Page) {
  let last = "";
  await expect(async () => {
    const before = last;
    last = JSON.stringify(await places(page));
    expect(last).toBe(before);
  }).toPass({ intervals: [100, 350] });
  return places(page);
}

export const noteAndField = async (page: Page) => ({
  ...(await boxes(page, { note: ".error:has(#error)", field: ".field" })),
  box: await page.locator("#url").inputValue(),
});
