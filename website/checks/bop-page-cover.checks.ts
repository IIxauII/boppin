import type { Page } from "@playwright/test";
import { expect, serveCover, test } from "./pages";

// The sleeve's cover is tried twice, 2 s apart (../../libs/bop/cases/covers.json), the drawn record showing meanwhile and after.
const COVER = "https://e-cdns-images.dzcdn.net/images/cover/never/1000x1000-000000-80-0-0.jpg";

const sleeve = (page: Page) =>
  page.evaluate(() => {
    const art = document.querySelector<HTMLElement>("#sleeve .art")!;
    const cover = art.querySelector("img")!;
    return { cover: getComputedStyle(cover).visibility === "visible", drawn: getComputedStyle(art).backgroundImage.startsWith("radial-gradient") };
  });

test("a sleeve's cover that fails is tried once more 2 s later, and shows when that try loads", async ({ openBopPage }) => {
  let served!: { tries: number; at: number[] };
  const { page, problems } = await openBopPage({ looking: false, song: { artworkUrl: COVER }, beforeLoad: async (context) => void (served = await serveCover(context, COVER, (tryNumber) => tryNumber === 1)) });
  await expect.poll(() => served.tries).toBeGreaterThanOrEqual(1);
  await expect.poll(() => sleeve(page)).toEqual({ cover: false, drawn: true });
  await expect.poll(() => served.tries, { timeout: 5000 }).toBeGreaterThanOrEqual(2);
  await expect.poll(() => sleeve(page)).toEqual({ cover: true, drawn: true });
  const apart = served.at[1]! - served.at[0]!;
  expect({ apart: apart >= 1900 && apart < 3000, problems: problems.filter((problem) => !problem.includes("503")) }).toEqual({ apart: true, problems: [] });
});

test("a sleeve's cover that fails twice is tried no more, and the drawn record stays", async ({ openBopPage }) => {
  let served!: { tries: number; at: number[] };
  const { page } = await openBopPage({ looking: false, song: { artworkUrl: COVER }, beforeLoad: async (context) => void (served = await serveCover(context, COVER, () => true)) });
  await expect.poll(() => served.tries, { timeout: 5000 }).toBeGreaterThanOrEqual(2);
  const triesAfterTwo = served.tries;
  await page.waitForTimeout(3000);
  expect({ tries: served.tries, sleeve: await sleeve(page) }).toEqual({ tries: triesAfterTwo, sleeve: { cover: false, drawn: true } });
});
