import type { Page } from "@playwright/test";
import {
  LANDING,
  PHONE_WITH_TOUCH,
  RECORD_SETTLES,
  SPOTIFY_LINK,
  expect,
  held,
  holdTheBopPageBack,
  paste,
  rowsShow,
  runOn,
  test,
  typeUntilSuggested,
  whenStill,
} from "./pages";
import { holds, triesToType, rpm } from "./waiting";

/** Where the record is, once it stands still. */
async function recordPlace(page: Page) {
  await whenStill(page);
  return page.locator(".deck").evaluate((deck) => ({ top: Math.round(deck.getBoundingClientRect().top) }));
}

test("a page brought back from the browser's cache after it was left during a wait is at rest, holding the paste in full ink", async ({
  openLanding,
  site,
}) => {
  // The page left during its wait comes back as it was left, still waiting. Playwright's Chromium may
  // give a fresh page on a real back/forward, so the check fires pageshow itself.
  const answer = held();
  const { page, posts, loads, problems } = await openLanding({ held: answer.until });
  await paste(page, SPOTIFY_LINK);
  await page.clock.runFor(RECORD_SETTLES);
  const waiting = await holds(page);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await page.clock.runFor(RECORD_SETTLES);
  const restored = await holds(page);
  const restoredRpm = await rpm(page);
  answer.release();
  await runOn(page, 5000);
  await test.step("it holds the paste in full ink with no note, its record turns twice a minute, and neither the bop nor a give-up comes afterwards", async () => {
    expect
      .soft({
        waiting: waiting.ink,
        restored,
        restoredRpm,
        after: await holds(page),
        now: page.url(),
        bopPageLoads: loads.filter((url) => url.startsWith(site.PAGE)),
      })
      .toEqual({
        waiting: "grey",
        restored: { box: SPOTIFY_LINK, ink: "full", told: "", note: null, tryAgain: null, focused: false },
        restoredRpm: [2],
        after: { box: SPOTIFY_LINK, ink: "full", told: "", note: null, tryAgain: null, focused: false },
        now: LANDING,
        bopPageLoads: [],
      });
  });
  await page.locator("#url").fill("");
  await typeUntilSuggested(page, "blinding lig");
  await rowsShow(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => posts.length).toBe(2);
  expect({ second: posts[1], problems }).toEqual({
    second: { by: "script", url: site.SUGGESTED_ROWS[0]!.link },
    problems: [],
  });
});

test("once the bop came the box stays greyed, and takes no focus and no typing, until the bop page takes its place", async ({
  openLanding,
  site,
}) => {
  const { page, submits, problems } = await openLanding();
  const left = await holdTheBopPageBack(page, site.PAGE);
  await paste(page, SPOTIFY_LINK);
  await left.until;
  const focused = await triesToType(page);
  const { box, ink, told, note } = await holds(page);
  expect({
    focused,
    box,
    ink,
    told,
    note,
    clear: await page.locator(".field .clear").isVisible(),
    submits,
    problems,
  }).toEqual({
    focused: { tapped: false, tabbed: false },
    box: SPOTIFY_LINK,
    ink: "grey",
    told: "",
    note: null,
    clear: false,
    submits: [SPOTIFY_LINK],
    problems: [],
  });
});

test("a page brought back from the browser's cache after its bop landed is at rest with an empty box", async ({
  openLanding,
  site,
}) => {
  const { page, problems } = await openLanding({ screen: PHONE_WITH_TOUCH });
  const left = await holdTheBopPageBack(page, site.PAGE);
  const rest = await recordPlace(page);
  await paste(page, SPOTIFY_LINK);
  await left.until;
  const landed = await holds(page);
  const up = await recordPlace(page);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  // At once: the page shows at rest, not the record flying back.
  const restoredRecord = await page
    .locator(".deck")
    .evaluate((deck) => ({ moving: deck.getAnimations().length, top: Math.round(deck.getBoundingClientRect().top) }));
  await page.clock.runFor(RECORD_SETTLES);
  expect({
    landed: landed.ink,
    up: up.top < rest.top,
    restored: await holds(page),
    restoredRecord,
    rpm: await rpm(page),
    busy: await page.locator("form.convert.busy").count(),
    problems,
  }).toEqual({
    landed: "grey",
    up: true,
    restored: { box: "", ink: "full", told: "", note: null, tryAgain: null, focused: false },
    restoredRecord: { moving: 0, top: rest.top },
    rpm: [2],
    busy: 0,
    problems: [],
  });
});
