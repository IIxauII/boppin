import type { Page } from "@playwright/test";
import { TIMES } from "../src/rules/look";
import {
  LANDING,
  NOT_ANSWERING,
  REFUSED,
  SPOTIFY_LINK,
  expect,
  held,
  paste,
  postedText,
  rowsShow,
  shownRows,
  test,
  type,
  typeUntilSuggested,
} from "./pages";
import { BOPS_ENDPOINT } from "../src/rules/endpoints";
import { holds } from "./waiting";

async function holdAfterFirst(page: Page) {
  const later = held();
  const asked: (string | null)[] = [];
  await page.route(new URL(BOPS_ENDPOINT, LANDING).href, async (route) => {
    asked.push(postedText(route.request()));
    if (asked.length > 1) await later.until;
    await route.fallback();
  });
  return { release: later.release, asked };
}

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
    expect.soft({ refused, describedBy, again, asked: second.asked }).toEqual({
      refused: { box: SPOTIFY_LINK, ink: "full", told: "", note: NOT_ANSWERING, tryAgain: "Try again", focused: false },
      describedBy: "error",
      again: { box: SPOTIFY_LINK, ink: "grey", told: "bopping", note: null, tryAgain: null, focused: false },
      asked: [SPOTIFY_LINK, SPOTIFY_LINK],
    });
  });
  second.release();
  await expect(page).toHaveURL(site.PAGE);
  expect(problems).toEqual([]);
});

test("a refusal that trying again can't help", async ({ openLanding }) => {
  const { page, submits, problems } = await openLanding({ answer: "refused" });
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
        submits: submits.length,
      })
      .toEqual({
        refused: { box: "https://example.com/x", ink: "full", told: "", note: REFUSED, tryAgain: null, focused: false },
        role: "alert",
        describedBy: "error",
        now: LANDING,
        submits: 1,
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

for (const [how, arrive] of [
  ["pasted", paste],
  ["typed", type],
] as const) {
  test(`Enter on a ${how} link boppin just refused asks again, though trying again can't help`, async ({
    openLanding,
  }) => {
    const { page, suggests, problems } = await openLanding({ answer: "refused" });
    const second = await holdAfterFirst(page);
    await arrive(page, SPOTIFY_LINK);
    if (how === "typed") await page.keyboard.press("Enter");
    await expect(page.locator("#error")).toHaveText(REFUSED);
    await page.locator("#url").press("Enter");
    await expect.poll(() => second.asked).toEqual([SPOTIFY_LINK, SPOTIFY_LINK]);
    const again = await holds(page);
    const linkRow = await page.locator(".suggest").isVisible();
    second.release();
    await expect(page.locator("#error")).toHaveText(REFUSED);
    expect({ again, linkRow, suggests, problems }).toEqual({
      again: { box: SPOTIFY_LINK, ink: "grey", told: "bopping", note: null, tryAgain: null, focused: false },
      linkRow: false,
      suggests: [],
      problems: [],
    });
  });
}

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
        .flatMap((keyframe: Readonly<ComputedKeyframe>) => Object.keys(keyframe))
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

test("Enter on the words a refused pick leaves takes the note away and shows their Suggestions again", async ({
  openLanding,
  site,
}) => {
  const { page, submits, suggests, problems } = await openLanding({ answer: "refused, can be tried again" });
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  await expect(page.locator("#error")).toHaveText(NOT_ANSWERING);
  await page.locator("#url").press("Enter");
  await rowsShow(page);
  const again = await holds(page);
  const [first] = await shownRows(page);
  const link = site.SUGGESTED_ROWS[0]!.link;
  expect({ again, first, submits, suggests, problems }).toEqual({
    again: { box: "blinding lig", ink: "full", told: "", note: null, tryAgain: null, focused: true },
    first: { link, on: true },
    submits: [link],
    suggests: ["blinding lig", "blinding lig"],
    problems: [],
  });
});
