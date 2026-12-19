import type { BrowserContext, Page, Request } from "@playwright/test";
import { RULES } from "../src/look";
import { expect, serveCover, test } from "./pages";

declare global {
  interface Window {
    coverShown: boolean[];
    coverRetries: number;
  }
}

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

const watchTheCover = (context: BrowserContext) =>
  context.addInitScript(() => {
    const shown: boolean[] = [];
    window.coverShown = shown;
    window.coverRetries = 0;
    document.addEventListener("DOMContentLoaded", () => {
      const cover = document.querySelector("#sleeve .art img");
      if (cover === null) return;
      const look = () => {
        const now = !cover.classList.contains("not-there");
        if (shown.at(-1) !== now) shown.push(now);
      };
      look();
      new MutationObserver(look).observe(cover, { attributes: true, attributeFilter: ["class"] });
      new MutationObserver((changes: readonly unknown[]) => {
        window.coverRetries += changes.length;
      }).observe(cover, { attributes: true, attributeFilter: ["src"] });
    });
  });

// The browser asks for the cover ahead of parsing. A failure before the label and the sleeve's image are both in the page
// goes to the label alone, and the image then asks for itself: a request more, but no try more.
const bothImagesAreThere = (request: Request) =>
  request.frame().locator("#sleeve .art img").waitFor({ state: "attached" });

const APART = RULES.sleeveCoverApart;

async function triesRunOut(page: Page, tries: () => number | Promise<number>) {
  const most = RULES.sleeveCoverTries;
  await expect.poll(tries, { timeout: APART * most + 3000 }).toBeGreaterThanOrEqual(most);
  await page.waitForTimeout(APART + 1000);
  expect({ tries: await tries(), sleeve: await sleeve(page) }).toEqual({
    tries: most,
    sleeve: { cover: false, drawn: true },
  });
}

test(`a sleeve's cover that fails is tried once more ${APART / 1000} s later, and shows when that try loads`, async ({
  openBopPage,
}) => {
  let served!: { tries: number; at: number[] };
  const { page, problems } = await openBopPage({
    looking: false,
    song: { artworkUrl: COVER },
    beforeLoad: async (context) => {
      served = await serveCover(context, COVER, (tryNumber) => tryNumber === 1, bothImagesAreThere);
      await watchTheCover(context);
    },
  });
  await expect.poll(() => served.tries, { timeout: APART + 3000 }).toBeGreaterThanOrEqual(2);
  await expect.poll(() => sleeve(page)).toEqual({ cover: true, drawn: true });
  const apart = served.at[1]! - served.at[0]!;
  expect({
    shown: await page.evaluate(() => window.coverShown),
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
    beforeLoad: async (context) => void (served = await serveCover(context, COVER, () => true, bothImagesAreThere)),
  });
  await triesRunOut(page, () => served.tries);
});

test("a sleeve's cover that failed before the page's script looked at it is tried once more, not twice", async ({
  openBopPage,
}) => {
  const { page } = await openBopPage({
    looking: false,
    // Chromium fails it as it parses the image, so the error event always comes after the script.
    song: { artworkUrl: "data:image/png;base64,AAAA" },
    beforeLoad: watchTheCover,
  });
  await triesRunOut(page, () => page.evaluate(() => 1 + window.coverRetries));
});
