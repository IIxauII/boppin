import type { Page } from "@playwright/test";
import { RULES, TIMES } from "../src/look";
import {
  LANDING,
  NOT_ANSWERING,
  PHONE_WITH_TOUCH,
  RECORD_SETTLES,
  REFUSED,
  SPOTIFY_LINK,
  expect,
  held,
  holdTheBopPageBack,
  keys,
  paste,
  rowsShow,
  runClockTo,
  runOn,
  test,
  turning,
  typeUntilSuggested,
  whenStill,
} from "./pages";

// The wait as ../libs/paste/cases/the-wait.json pins it, on the real page with the clock moved by
// hand: what shows and what a screen reader is told at a given moment of it.

const TAKING_A_WHILE = "A music app is taking a while.";

/** What the first screen holds: the box's text and ink, the status line, the note and its Try again, and where the focus is. */
const holds = (page: Page) =>
  page.locator("form.convert").evaluate((form: HTMLFormElement) => {
    const input = form.querySelector<HTMLInputElement>("#url")!;
    const probe = document.createElement("span");
    probe.style.color = "var(--muted)";
    form.append(probe);
    const muted = getComputedStyle(probe).color;
    probe.remove();
    const tryAgain = form.querySelector<HTMLElement>(".try-again");
    return {
      box: input.value,
      ink: getComputedStyle(input).color === muted ? "grey" : "full",
      told: form.querySelector(".bopping[role=status]")?.textContent ?? null,
      note: document.querySelector("#error")?.textContent ?? null,
      tryAgain: tryAgain !== null && tryAgain.checkVisibility() ? tryAgain.textContent : null,
      focused: document.activeElement === input,
    };
  });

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

/** A tap on the box, then the box reached by the keyboard, each with typing and Enter after it: whether either gave it the focus. */
async function triesToType(page: Page) {
  const typing = async () => {
    const { focused } = await holds(page);
    await keys(page, " x");
    await page.keyboard.press("Enter");
    return focused;
  };
  await page.locator("#url").click();
  const tapped = await typing();
  await page.locator("#url").press("Tab");
  await page.keyboard.press("Shift+Tab");
  return { tapped, tabbed: await typing() };
}

const now = (page: Page) => page.evaluate(() => performance.now());

const rpm = (page: Page) => turning(page, ".deck .platter");

/** Where the record is, once it stands still. */
async function recordPlace(page: Page) {
  await whenStill(page);
  return page.locator(".deck").evaluate((deck) => ({ top: Math.round(deck.getBoundingClientRect().top) }));
}

/** Holds every post to the paste endpoint after the first until `release()`; `asked` is what each one asked for, held or not. */
async function holdAfterFirst(page: Page) {
  const later = held();
  const asked: (string | null)[] = [];
  await page.route(`${LANDING}api/v1/paste`, async (route) => {
    asked.push(new URLSearchParams(route.request().postData() ?? "").get("url"));
    if (asked.length > 1) await later.until;
    await route.fallback();
  });
  return { release: later.release, asked };
}

test("during a wait", async ({ openLanding }) => {
  const answer = held();
  const { page, submits, problems } = await openLanding({ held: answer.until, answer: "refused" });
  const idle = await rpm(page);
  const start = await now(page);
  await paste(page, SPOTIFY_LINK);
  const started = await holds(page);
  await runClockTo(page, start + 1 + 1900);
  const at1_9 = await holds(page);
  await runClockTo(page, start + 1 + 2000);
  const at2 = await holds(page);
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

test("a refusal that trying again can help", async ({ openLanding, site }) => {
  const { page, problems } = await openLanding({
    answer: (post) => (post === 0 ? "refused, can be tried again" : "bop"),
  });
  const second = await holdAfterFirst(page);
  await paste(page, SPOTIFY_LINK);
  await expect(page.locator("#error")).toHaveText(NOT_ANSWERING);
  const refused = await holds(page);
  const describedBy = await page.locator("#url").getAttribute("aria-describedby");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => second.asked.length).toBe(2);
  const again = await holds(page);
  await test.step("the note shows the reason with Try again under it and takes no focus; Try again takes the note away and waits again with the paste", () => {
    expect.soft({ refused, describedBy, again, posts: second.asked }).toEqual({
      refused: { box: SPOTIFY_LINK, ink: "full", told: "", note: NOT_ANSWERING, tryAgain: "Try again", focused: false },
      describedBy: "error",
      again: { box: SPOTIFY_LINK, ink: "grey", told: "bopping", note: null, tryAgain: null, focused: false },
      posts: [SPOTIFY_LINK, SPOTIFY_LINK],
    });
  });
  second.release();
  await expect(page).toHaveURL(site.PAGE);
  expect(problems).toEqual([]);
});

test("a refusal that trying again can't help", async ({ openLanding }) => {
  const { page, posts, problems } = await openLanding({ answer: "refused" });
  await paste(page, "https://example.com/x");
  await expect(page.locator("#error")).toHaveText(REFUSED);
  const refused = await holds(page);
  await test.step("the note shows the reason, read out, with no Try again; the box holds the paste in full ink and takes no focus", async () => {
    expect
      .soft({
        refused,
        role: await page.locator("#error").getAttribute("role"),
        describedBy: await page.locator("#url").getAttribute("aria-describedby"),
        now: page.url(),
        posts: posts.length,
      })
      .toEqual({
        refused: { box: "https://example.com/x", ink: "full", told: "", note: REFUSED, tryAgain: null, focused: false },
        role: "alert",
        describedBy: "error",
        now: LANDING,
        posts: 1,
      });
  });
  await page.locator("#url").click();
  const tapped = await page.locator("#error").count();
  await page.keyboard.press("End");
  await page.keyboard.type("y");
  await test.step("the note stays when the box is tapped, and goes at the first change to it", async () => {
    expect
      .soft({
        tapped,
        errors: await page.locator(".error").count(),
        describedBy: await page.locator("#url").getAttribute("aria-describedby"),
        problems,
      })
      .toEqual({ tapped: 1, errors: 0, describedBy: null, problems: [] });
  });
});

test("a refusal's note fades in, with Reduce Motion too, and never shows with the link's row", async ({
  openLanding,
}) => {
  const fade = async (reducedMotion: "no-preference" | "reduce") => {
    const { page } = await openLanding({ answer: "refused", reducedMotion });
    await paste(page, "https://example.com/x");
    await expect(page.locator("#error")).toHaveText(REFUSED);
    const fades = await page.locator(".error").evaluate((shown: HTMLElement) => {
      const { animationName, animationDuration } = getComputedStyle(shown);
      // Run again, as the note's own may have ended before the check looks.
      shown.style.animation = "none";
      shown.getBoundingClientRect();
      shown.style.animation = "";
      const [animation] = shown.getAnimations();
      if (!(animation?.effect instanceof KeyframeEffect)) return null;
      const everyKeyframes = ["offset", "computedOffset", "easing", "composite"];
      const changes = animation.effect
        .getKeyframes()
        .flatMap((keyframe) => Object.keys(keyframe))
        .filter((name) => !everyKeyframes.includes(name));
      animation.pause();
      animation.currentTime = 0;
      const first = getComputedStyle(shown).opacity;
      animation.finish();
      return {
        animationName,
        animationDuration,
        changes: [...new Set(changes)],
        from: first,
        to: getComputedStyle(shown).opacity,
      };
    });
    return { fades, linkRow: await page.locator(".suggest").isVisible() };
  };
  const faded = {
    fades: {
      animationName: "note-in",
      animationDuration: `${TIMES.noteFadeIn / 1000}s`,
      changes: ["opacity"],
      from: "0",
      to: "1",
    },
    linkRow: false,
  };
  expect({ moving: await fade("no-preference"), still: await fade("reduce") }).toEqual({ moving: faded, still: faded });
});

test("a refused pick leaves the typed words in the box, and Try again asks for the pick again", async ({
  openLanding,
  site,
}) => {
  const { page, problems } = await openLanding({
    answer: (post) => (post === 0 ? "refused, can be tried again" : "bop"),
  });
  const { asked } = await holdAfterFirst(page);
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  await expect(page.locator("#error")).toHaveText(NOT_ANSWERING);
  const refused = await holds(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => asked.length).toBe(2);
  const again = await holds(page);
  const link = site.SUGGESTED_ROWS[0]!.link;
  expect({ refused, again, asked, problems }).toEqual({
    refused: { box: "blinding lig", ink: "full", told: "", note: NOT_ANSWERING, tryAgain: "Try again", focused: false },
    again: { box: "blinding lig", ink: "grey", told: "bopping", note: null, tryAgain: null, focused: false },
    asked: [link, link],
    problems: [],
  });
});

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
