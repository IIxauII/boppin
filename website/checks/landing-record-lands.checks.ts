import type { BrowserContext, Page } from "@playwright/test";
import {
  DESKTOP_WITH_A_MOUSE,
  PHONE_WITH_TOUCH,
  RECORD_SETTLES,
  SPOTIFY_LINK,
  WIDE_TOUCH_SCREEN,
  expect,
  held,
  paste,
  test,
  turning,
} from "./pages";
import { recordPlaces } from "./record-places";

declare global {
  interface Window {
    revealed: Promise<{ transition: "ran" | "skipped" | "none"; groups: string[] }>;
  }
}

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
                      ({ effect }) =>
                        (effect instanceof KeyframeEffect ? effect.pseudoElement : null)?.match(
                          /^::view-transition-[a-z-]+\((.+)\)$/u,
                        )?.[1] ?? [],
                    ),
                ),
              ].toSorted(),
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
      moves: disc
        .getAnimations()
        .map((animation) => (animation instanceof CSSAnimation ? animation.animationName : null)),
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
  const rest = await recordPlaces(page);
  await paste(page, SPOTIFY_LINK);
  const animating = await page.evaluate(() => document.getAnimations().length);
  const waiting = await recordPlaces(page);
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
