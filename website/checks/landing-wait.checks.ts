import type { Page } from "@playwright/test";
import { RULES } from "../src/look";
import {
  LANDING,
  NOT_ANSWERING,
  RECORD_SETTLES,
  REFUSED,
  SPOTIFY_LINK,
  expect,
  held,
  paste,
  runClockTo,
  runOn,
  test,
} from "./pages";
import { holds, triesToType, now, rpm } from "./waiting";

// The wait as ../libs/paste/cases/the-wait.json pins it, on the real page with the clock moved by
// hand: what shows and what a screen reader is told at a given moment of it.

const TAKING_A_WHILE = "A music app is taking a while.";

/** Every element whose own text says "bopping", drawn bigger than the 1 px a screen reader's line takes: none should be. */
const boppingInSight = (page: Page) =>
  page.evaluate(
    () =>
      Array.from(document.querySelectorAll("body *"))
        .filter((element) =>
          Array.from(element.childNodes).some(
            (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").includes("bopping"),
          ),
        )
        .filter((element) => {
          const box = element.getBoundingClientRect();
          return element.checkVisibility() && box.width > 1 && box.height > 1;
        }).length,
  );

/** What the first screen holds once the page has been open for `ms`. */
async function holdsAt(page: Page, ms: number) {
  await runClockTo(page, ms);
  return holds(page);
}

test("during a wait", async ({ openLanding }) => {
  const answer = held();
  const { page, submits, problems } = await openLanding({ held: answer.until, answer: "refused" });
  const idle = await rpm(page);
  const start = await now(page);
  await paste(page, SPOTIFY_LINK);
  const started = await holds(page);
  const at1_9 = await holdsAt(page, start + 1 + 1900);
  const at2 = await holdsAt(page, start + 1 + 2000);
  await test.step('no "bopping" is in sight: the status line says it, hidden from sight, and "A music app is taking a while." 2 s in; the box holds the paste greyed', async () => {
    const waiting = { box: SPOTIFY_LINK, ink: "grey", note: null, tryAgain: null, focused: false };
    expect.soft({ inSight: await boppingInSight(page), started, at1_9, at2 }).toEqual({
      inSight: 0,
      started: { ...waiting, told: "bopping" },
      at1_9: { ...waiting, told: "bopping" },
      at2: { ...waiting, told: TAKING_A_WHILE },
    });
  });
  const focused = await triesToType(page);
  await runOn(page, RECORD_SETTLES - 2000);
  const fast = await rpm(page);
  await test.step("the record turns 25 times a minute while it waits, and the box takes no focus, no typing and no Enter meanwhile", async () => {
    expect
      .soft({
        idle,
        fast,
        focused,
        box: (await holds(page)).box,
        submits,
        panel: await page.locator(".suggest").isHidden(),
      })
      .toEqual({
        idle: [2],
        fast: [25],
        focused: { tapped: false, tabbed: false },
        box: SPOTIFY_LINK,
        submits: [SPOTIFY_LINK],
        panel: true,
      });
  });
  answer.release();
  await expect(page.locator("#error")).toHaveText(REFUSED);
  await page.clock.runFor(RECORD_SETTLES);
  await test.step("a refusal ends the wait: the status line goes quiet and the record turns twice a minute again", async () => {
    expect
      .soft({ told: (await holds(page)).told, rpm: await rpm(page), problems })
      .toEqual({ told: "", rpm: [2], problems: [] });
  });
});

const GIVES_UP_AT = `${RULES.giveUp / 1000} s`;

test(`the give-up at ${GIVES_UP_AT}`, async ({ openLanding, site }) => {
  // The first post's bop comes only after the give-up; Try again's post gets its bop at once.
  const late = held();
  const { page, posts, loads, problems } = await openLanding({ held: late.until });
  const start = await now(page);
  await paste(page, SPOTIFY_LINK);
  await runClockTo(page, start + 1 + RULES.giveUp - 100);
  const justBefore = await holds(page);
  await runClockTo(page, start + 1 + RULES.giveUp);
  const atGiveUp = await holds(page);
  await test.step(`the wait gives up ${GIVES_UP_AT} in with its refusal and Try again, the paste in the box in full ink`, async () => {
    expect.soft({ justBefore, atGiveUp, role: await page.locator("#error").getAttribute("role") }).toEqual({
      justBefore: { box: SPOTIFY_LINK, ink: "grey", told: TAKING_A_WHILE, note: null, tryAgain: null, focused: false },
      atGiveUp: {
        box: SPOTIFY_LINK,
        ink: "full",
        told: "",
        note: NOT_ANSWERING,
        tryAgain: "Try again",
        focused: false,
      },
      role: "alert",
    });
  });
  late.release();
  await runOn(page, 1000);
  await test.step("a bop that arrives after the give-up opens no page", async () => {
    expect
      .soft({
        now: page.url(),
        bopPageLoads: loads.filter((url) => url.startsWith(site.PAGE)),
        note: (await holds(page)).note,
      })
      .toEqual({ now: LANDING, bopPageLoads: [], note: NOT_ANSWERING });
  });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page).toHaveURL(site.PAGE);
  expect({ posts, problems }).toEqual({
    posts: [
      { by: "script", url: SPOTIFY_LINK },
      { by: "script", url: SPOTIFY_LINK },
    ],
    problems: [],
  });
});
