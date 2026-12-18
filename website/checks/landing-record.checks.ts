import type { BrowserContext, Page } from "@playwright/test";
import { RULES } from "../src/look";
import type { Screen } from "./pages";
import {
  DESKTOP_WITH_A_MOUSE,
  NOT_ANSWERING,
  PHONES_PICK_SCREENS,
  PHONE_WITH_TOUCH,
  RECORD_SETTLES,
  REFUSED,
  SPOTIFY_LINK,
  WIDE_TOUCH_SCREEN,
  expect,
  held,
  holdTheBopPageBack,
  paste,
  runClockTo,
  serveCover,
  test,
  turning,
  typeUntilSuggested,
  whenStill,
} from "./pages";

// The record as the wait (#310): it rises to wait in the middle of the window at the sleeve's height,
// lands in the Bop page's sleeve by a view transition, and goes back to its rest on a refusal.

type Box = { left: number; top: number; width: number; middle: number };

declare global {
  interface Window {
    revealed: Promise<{ transition: "ran" | "skipped" | "none"; groups: string[] }>;
  }
}

/** Where the record, the wordmark and the Settings button are, once they stand still. */
async function places(page: Page) {
  await whenStill(page);
  return page.evaluate(() => {
    const box = (selector: string) => {
      const r = document.querySelector(selector)!.getBoundingClientRect();
      return {
        left: Math.round(r.left),
        top: Math.round(r.top),
        width: Math.round(r.width),
        middle: Math.round(r.left + r.width / 2),
        bottom: Math.round(r.bottom),
      };
    };
    return {
      record: box(".deck"),
      wordmark: box(".hero .wordmark"),
      settingsButton: box(".settings-button"),
      window: innerWidth,
    };
  });
}

/** Where the Bop page's record is, half out of the sleeve, once it has slid out, on the same screen. */
async function recordInTheSleeve(
  openBopPage: (options: { viewport: Screen["viewport"] }) => Promise<{ page: Page }>,
  screen: Screen,
): Promise<Box> {
  const { page } = await openBopPage({ viewport: screen.viewport });
  return page.locator(".cover .disc").evaluate(async (disc) => {
    await Promise.all(disc.getAnimations().map((animation) => animation.finished));
    const r = disc.getBoundingClientRect();
    return {
      left: Math.round(r.left),
      top: Math.round(r.top),
      width: Math.round(r.width),
      middle: Math.round(r.left + r.width / 2),
    };
  });
}

const label = (page: Page) =>
  page
    .locator(".deck .disc-label")
    .evaluate((element) => (element instanceof HTMLImageElement ? element.src : "boppin's own"));

for (const screen of PHONES_PICK_SCREENS) {
  test(`on ${screen.name} the record rises to wait in the middle of the window at the sleeve's size and height, the wordmark small in the top row, and a refusal puts both back`, async ({
    openLanding,
    openBopPage,
  }) => {
    const sleeve = await recordInTheSleeve(openBopPage, screen);
    const answer = held();
    const { page, problems } = await openLanding({ screen, held: answer.until, answer: "refused" });
    const rest = await places(page);
    await paste(page, SPOTIFY_LINK);
    const waiting = await places(page);
    // The top row is the Settings button's row: where the sleeve is higher than its bottom edge, the record waits just under it.
    const underTheTopRow = waiting.settingsButton.bottom + 16;
    await test.step("it waits centred sideways, as wide as the record in the sleeve, at the sleeve's height or just under the top row", () => {
      expect.soft(Math.abs(waiting.record.middle - waiting.window / 2), "centred sideways").toBeLessThanOrEqual(1);
      expect.soft(Math.abs(waiting.record.width - sleeve.width), "as wide as in the sleeve").toBeLessThanOrEqual(2);
      expect
        .soft(Math.abs(waiting.record.top - Math.max(sleeve.top, underTheTopRow)), "at the sleeve's height")
        .toBeLessThanOrEqual(2);
    });
    await test.step("the wordmark is 110 px wide, in the top row beside the Settings button", () => {
      expect.soft(Math.abs(waiting.wordmark.width - 110)).toBeLessThanOrEqual(2);
      expect.soft(waiting.wordmark.top).toBeLessThan(waiting.settingsButton.bottom);
    });
    answer.release();
    await expect(page.locator("#error")).toHaveText(REFUSED);
    const refused = await places(page);
    expect
      .soft(
        { record: refused.record, wordmark: refused.wordmark, problems },
        "a refusal puts the record back at its rest and the wordmark at its size",
      )
      .toEqual({ record: rest.record, wordmark: rest.wordmark, problems: [] });
  });
}

test(`on a phone the give-up at ${RULES.giveUp / 1000} s puts the record back at its rest and the wordmark at its size`, async ({
  openLanding,
}) => {
  const { page, problems } = await openLanding({ screen: PHONE_WITH_TOUCH, held: new Promise(() => {}) });
  const rest = await places(page);
  const start = await page.evaluate(() => performance.now());
  await paste(page, SPOTIFY_LINK);
  const waiting = await places(page);
  await runClockTo(page, start + 1 + RULES.giveUp);
  await expect(page.locator("#error")).toHaveText(NOT_ANSWERING);
  const gaveUp = await places(page);
  expect({
    rose: waiting.record.top < rest.record.top,
    record: gaveUp.record,
    wordmark: gaveUp.wordmark,
    problems,
  }).toEqual({ rose: true, record: rest.record, wordmark: rest.wordmark, problems: [] });
});

test(`on ${DESKTOP_WITH_A_MOUSE.name} the record turns at the wait's speed where it rests, and the wordmark keeps its size`, async ({
  openLanding,
}) => {
  const { page, problems } = await openLanding({ screen: DESKTOP_WITH_A_MOUSE, held: new Promise(() => {}) });
  const rest = await places(page);
  await paste(page, SPOTIFY_LINK);
  await page.clock.runFor(RECORD_SETTLES);
  const waiting = await places(page);
  expect({
    record: waiting.record,
    wordmark: waiting.wordmark,
    rpm: await turning(page, ".deck .platter"),
    problems,
  }).toEqual({ record: rest.record, wordmark: rest.wordmark, rpm: [25], problems: [] });
});

const COVER = "https://e-cdns-images.dzcdn.net/images/cover/blinding/250x250-000000-80-0-0.jpg";

test("a picked Suggestion's cover is the record's label from the pick, a refusal takes it off, and Try again puts it back; a pasted link's label stays boppin's own while it waits", async ({
  openLanding,
  site,
}) => {
  const rows = site.SUGGESTED_ROWS.map((row, index) => (index === 0 ? { ...row, cover: COVER } : row));
  const answer = held();
  const { page, problems } = await openLanding({
    screen: PHONE_WITH_TOUCH,
    held: answer.until,
    answer: "refused, can be tried again",
    suggest: () => ({ rows, delay: 0 }),
  });
  await serveCover(page, COVER);
  const atRest = await label(page);
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  const picked = await label(page);
  answer.release();
  await expect(page.locator("#error")).toHaveText(NOT_ANSWERING);
  const refused = await label(page);
  // Read as the click starts the wait again, before its own refusal comes.
  const again = await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>(".try-again")!.click();
    const shown = document.querySelector(".deck .disc-label")!;
    return shown instanceof HTMLImageElement ? shown.src : "boppin's own";
  });
  await expect(page.locator("#error")).toHaveText(NOT_ANSWERING);
  await page.locator("#url").fill("");
  await paste(page, SPOTIFY_LINK);
  const pasted = await label(page);
  expect({ atRest, picked, refused, again, pasted, problems }).toEqual({
    atRest: "boppin's own",
    picked: COVER,
    refused: "boppin's own",
    again: COVER,
    pasted: "boppin's own",
    problems: [],
  });
});

test("a picked Suggestion's cover stays the record's label once its bop came, until the bop page takes its place", async ({
  openLanding,
  site,
}) => {
  const rows = site.SUGGESTED_ROWS.map((row, index) => (index === 0 ? { ...row, cover: COVER } : row));
  const { page, problems } = await openLanding({ screen: PHONE_WITH_TOUCH, suggest: () => ({ rows, delay: 0 }) });
  await serveCover(page, COVER);
  const left = await holdTheBopPageBack(page, site.PAGE);
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  await left.until;
  expect({
    lands: await page.locator("body").evaluate((body) => body.classList.contains("record-lands")),
    label: await label(page),
    problems,
  }).toEqual({ lands: true, label: COVER, problems: [] });
});

/** Tells the check how each page after the landing page was revealed: by a view transition that ran, by one skipped, or plainly; and the names of what the transition moved or faded. */
const watchReveals = (context: BrowserContext) =>
  context.addInitScript(() => {
    window.revealed = new Promise((resolve) => {
      addEventListener("pagereveal", (event) => {
        const transition = event.viewTransition;
        if (!transition) {
          resolve({ transition: "none", groups: [] });
          return;
        }
        resolve(
          transition.ready.then(
            () => ({
              transition: "ran",
              groups: [
                ...new Set(
                  document
                    .getAnimations()
                    .flatMap(
                      (animation) =>
                        (animation.effect as KeyframeEffect).pseudoElement?.match(
                          /^::view-transition-[a-z-]+\((.+)\)$/,
                        )?.[1] ?? [],
                    ),
                ),
              ].sort(),
            }),
            () => ({ transition: "skipped", groups: [] }),
          ),
        );
      });
    });
  });

/** Stops the landing page's record at half a turn, standing still, so the Bop page's record shows whether it took the angle over. */
const stopTheRecordAtHalfATurn = (page: Page) =>
  page.locator(".deck .platter").evaluate((platter) => {
    const [spin] = platter.getAnimations();
    spin!.currentTime = 30_000;
    spin!.playbackRate = 0;
  });

/** The Bop page's record: its angle in degrees, and the names of the animations that move it. */
const sleeveRecord = (page: Page) =>
  page.locator(".cover .disc").evaluate((disc) => {
    const [spin] = disc.querySelector(".platter")!.getAnimations();
    return {
      angle: Math.round(((Number(spin!.currentTime) % 60_000) / 60_000) * 360),
      moves: disc.getAnimations().map((animation) => (animation as CSSAnimation).animationName),
    };
  });

for (const screen of [PHONE_WITH_TOUCH, WIDE_TOUCH_SCREEN, DESKTOP_WITH_A_MOUSE]) {
  test(`on ${screen.name} the record lands in the sleeve by a view transition, at the angle it had, and slows to the Bop page's turning`, async ({
    openLanding,
    site,
  }) => {
    const answer = held();
    const { page, context, problems } = await openLanding({ screen, held: answer.until });
    await watchReveals(context);
    await paste(page, SPOTIFY_LINK);
    await page.clock.runFor(RECORD_SETTLES);
    await stopTheRecordAtHalfATurn(page);
    answer.release();
    await expect(page).toHaveURL(site.PAGE);
    const revealed = await page.evaluate(() => window.revealed);
    const landed = await sleeveRecord(page);
    await page.clock.runFor(RECORD_SETTLES);
    expect({ revealed, landed, rpm: await turning(page, ".cover .platter"), problems }).toEqual({
      revealed: { transition: "ran", groups: ["record", "root", "sleeve"] },
      landed: { angle: 180, moves: ["settle"] },
      rpm: [2],
      problems: [],
    });
  });
}

test("where the browser runs no view transition, the Bop page's own record slides out of the sleeve", async ({
  openLanding,
  site,
}) => {
  const { page, context, problems } = await openLanding({ screen: PHONE_WITH_TOUCH });
  await watchReveals(context);
  // As a browser without cross-document view transitions, or one whose Bop page took over 4 s.
  await page.evaluate(() => {
    addEventListener("pageswap", (event) => event.viewTransition?.skipTransition());
  });
  await paste(page, SPOTIFY_LINK);
  await expect(page).toHaveURL(site.PAGE);
  const revealed = await page.evaluate(() => window.revealed);
  expect({ revealed: revealed.transition, moves: (await sleeveRecord(page)).moves, problems }).toEqual({
    revealed: "none",
    moves: ["slide"],
    problems: [],
  });
});

test("with Reduce Motion the record waits in the middle at once, nothing animates, and no view transition runs", async ({
  openLanding,
  site,
}) => {
  const answer = held();
  const { page, context, problems } = await openLanding({
    screen: PHONE_WITH_TOUCH,
    reducedMotion: "reduce",
    held: answer.until,
  });
  await watchReveals(context);
  const rest = await places(page);
  await paste(page, SPOTIFY_LINK);
  const animating = await page.evaluate(() => document.getAnimations().length);
  const waiting = await places(page);
  answer.release();
  await expect(page).toHaveURL(site.PAGE);
  const revealed = await page.evaluate(() => window.revealed);
  expect({
    rose: waiting.record.top < rest.record.top,
    animating,
    revealed: revealed.transition,
    bopPageAnimating: await page.evaluate(() => document.getAnimations().length),
    problems,
  }).toEqual({
    rose: true,
    animating: 0,
    revealed: "none",
    bopPageAnimating: 0,
    problems: [],
  });
});
