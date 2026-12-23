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

test("a page that changes its own address while the extension finds out is covered all the same", async ({
  newContext,
}) => {
  const { page } = await openMusicAppPage(newContext, { at: `${SONG}?si=a`, answers: never });
  await expect(close(page)).toBeVisible();
});

test("a tap on the record never reaches the page, also once it could have been blank no longer", async ({
  newContext,
}) => {
  const { page } = await openMusicAppPage(newContext, { answers: never, stopped: true });
  await page.clock.runFor(1500);
  await expect(close(page)).toBeVisible();
  await page.touchscreen.tap(100, 400);
  expect(await page.evaluate(() => window.heard)).toEqual([]);
});

const onAgainLater = () => {
  const now = held();
  return { catches: { kept: false, now: () => now.until.then(() => true) }, isOnAgain: now.release };
};

for (const [use, uses] of [
  ["tapped", (page: Page) => page.locator("#play").tap()],
  ["scrolled", (page: Page) => page.mouse.wheel(0, 300)],
  ["typed on", (page: Page) => page.keyboard.press("PageDown")],
] as const) {
  test(`switched on again, a page ${use} before the extension hears of it is left alone`, async ({ newContext }) => {
    const { catches, isOnAgain } = onAgainLater();
    const { page, asked } = await openMusicAppPage(newContext, { answers: never, catches });
    await uses(page);
    isOnAgain();
    await page.waitForTimeout(200);
    await isWholeAndUsable(page);
    expect(asked).toEqual([]);
  });
}

test("switched on again, a page is left alone where the extension hears of it only after 10 s", async ({
  newContext,
}) => {
  const { catches, isOnAgain } = onAgainLater();
  const { page, asked } = await openMusicAppPage(newContext, { answers: never, catches, stopped: true });
  await page.clock.runFor(10_000);
  isOnAgain();
  await page.waitForTimeout(200);
  await isWholeAndUsable(page);
  expect(asked).toEqual([]);
});
