import type { BrowserContext, Page } from "@playwright/test";
import { RULES } from "../src/look";
import { expect, serveCover, test } from "./pages";

// The sleeve's cover is tried as ../libs/bop/cases/covers.json says, the drawn record showing meanwhile and after.
const COVER = "https://e-cdns-images.dzcdn.net/images/cover/never/1000x1000-000000-80-0-0.jpg";

const sleeve = (page: Page) =>
  page.evaluate(() => {
    const art = document.querySelector<HTMLElement>("#sleeve .art")!;
    const cover = art.querySelector("img")!;
    return {
      cover: getComputedStyle(cover).visibility === "visible",
      drawn: getComputedStyle(art).backgroundImage.startsWith("radial-gradient"),
    };
  });

/** Whether the sleeve showed its cover, each time that changed, from the page's first look at it. */
const watchTheCover = (context: BrowserContext) =>
  context.addInitScript(() => {
    const shown: boolean[] = [];
    (window as unknown as { coverShown: boolean[] }).coverShown = shown;
    document.addEventListener("DOMContentLoaded", () => {
      const cover = document.querySelector("#sleeve .art img");
      if (cover === null) return;
      const look = () => {
        const now = !cover.classList.contains("not-there");
        if (shown.at(-1) !== now) shown.push(now);
      };
      look();
      new MutationObserver(look).observe(cover, { attributes: true, attributeFilter: ["class"] });
    });
  });

const APART = RULES.sleeveCoverApart;

test(`a sleeve's cover that fails is tried once more ${APART / 1000} s later, and shows when that try loads`, async ({
  openBopPage,
}) => {
  let served!: { tries: number; at: number[] };
  const { page, problems } = await openBopPage({
    looking: false,
    song: { artworkUrl: COVER },
    beforeLoad: async (context) => {
      served = await serveCover(context, COVER, (tryNumber) => tryNumber === 1);
      await watchTheCover(context);
    },
  });
  await expect.poll(() => served.tries, { timeout: APART + 3000 }).toBeGreaterThanOrEqual(2);
  await expect.poll(() => sleeve(page)).toEqual({ cover: true, drawn: true });
  const apart = served.at[1]! - served.at[0]!;
  expect({
    shown: await page.evaluate(() => (window as unknown as { coverShown: boolean[] }).coverShown),
    apart: apart >= APART - 100 && apart < APART + 1500,
    problems: problems.filter((problem) => !problem.includes("503")),
  }).toEqual({ shown: [false, true], apart: true, problems: [] });
});

test("a sleeve's cover that fails each of its tries is tried no more, and the drawn record stays", async ({
  openBopPage,
}) => {
  let served!: { tries: number; at: number[] };
  const { page } = await openBopPage({
    looking: false,
    song: { artworkUrl: COVER },
    beforeLoad: async (context) => void (served = await serveCover(context, COVER, () => true)),
  });
  await expect
    .poll(() => served.tries, { timeout: APART * RULES.sleeveCoverTries + 3000 })
    .toBeGreaterThanOrEqual(RULES.sleeveCoverTries);
  await page.waitForTimeout(APART + 1000);
  expect({ tries: served.tries, sleeve: await sleeve(page) }).toEqual({
    tries: RULES.sleeveCoverTries,
    sleeve: { cover: false, drawn: true },
  });
});
