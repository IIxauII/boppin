import type { Page } from "@playwright/test";
import { close, IN_THE_SAVED_MUSIC_APP, isWholeAndUsable, never, openMusicAppPage, SONG } from "./open-music-app-page";
import { expect, held, test } from "./pages";

const shownAtFirst = (page: Page) => page.evaluate(() => window.shownAtFirst);
const isShown = (page: Page) => page.evaluate(() => window.isShown());

test("switched off in the boppin app, no song's page is covered or looked up", async ({ newContext }) => {
  const { page, asked } = await openMusicAppPage(newContext, {
    answers: never,
    catches: { kept: false, now: () => Promise.resolve(false) },
  });
  expect(await isShown(page)).toBe(true);
  await isWholeAndUsable(page);
  expect(asked).toHaveLength(0);
});

test("the page stays blank until the extension knows whether to cover it, and shows if it never does", async ({
  newContext,
}) => {
  const covered = await openMusicAppPage(newContext, { answers: never });
  await expect(close(covered.page)).toBeVisible();
  expect(await shownAtFirst(covered.page)).toBe(false);
  expect(await isShown(covered.page)).toBe(true);

  const { page } = await openMusicAppPage(newContext, { answers: never, catches: "never read" });
  expect(await shownAtFirst(page)).toBe(false);
  await isWholeAndUsable(page);
});

test("switched on again, the next song's page is caught, also where the first question fails", async ({
  newContext,
}) => {
  const { page } = await openMusicAppPage(newContext, {
    answers: ({ address }) => Promise.resolve({ goTo: address === SONG ? IN_THE_SAVED_MUSIC_APP : "" }),
    catches: { kept: false, now: () => Promise.resolve(true) },
  });
  await expect(page).toHaveURL(IN_THE_SAVED_MUSIC_APP);
});

test("switched on again, a page in use before the extension hears of it is left alone", async ({ newContext }) => {
  const now = held();
  const { page, asked } = await openMusicAppPage(newContext, {
    answers: never,
    catches: { kept: false, now: () => now.until.then(() => true) },
  });
  await isWholeAndUsable(page);
  now.release();
  await page.waitForTimeout(200);
  await isWholeAndUsable(page);
  expect(asked).toEqual([]);
});
