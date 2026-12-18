import type { Page } from "@playwright/test";
import { CURVES, EMPTY_SLEEVE, MEASURES, TIMES } from "../src/look";
import { PHONE_WITH_TOUCH, expect, raiseKeyboard, test } from "./pages";

// What the look states and only a drawn or moving page shows: the pixels of a screenshot, and the moves' own timing.

type Place = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

/** The reds of a screenshot's pixels, row by row, read in a blank page: the site's own policy lets it load no data. */
async function reds(page: Page, clip: Place): Promise<number[][]> {
  const picture = (await page.screenshot({ clip, animations: "disabled" })).toString("base64");
  const blank = await page.context().newPage();
  const rows = await blank.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
    canvas.drawImage(image, 0, 0);
    const { data, width, height } = canvas.getImageData(0, 0, image.width, image.height);
    return Array.from({ length: height }, (_row, y) =>
      Array.from({ length: width }, (_pixel, x) => data[(y * width + x) * 4]!),
    );
  }, picture);
  await blank.close();
  return rows;
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`in ${colorScheme} the paper grain lies behind the landing page, a bop page and Settings`, async ({
    openLanding,
    openBopPage,
    openSite,
  }) => {
    const pages = {
      landing: (await openLanding({ colorScheme })).page,
      bopPage: (await openBopPage({ looking: false, colorScheme })).page,
      settings: (await openSite({ colorScheme })).page,
    };
    const corner = { x: 0, y: 0, width: 12, height: 200 };
    for (const [name, page] of Object.entries(pages)) {
      const shades = new Set((await reds(page, corner)).flat());
      expect.soft(shades.size, `${name}'s shades`).toBeGreaterThan(3);
      expect.soft(shades, `${name}'s own colour`).toContain(colorScheme === "light" ? 255 : 0);
    }
  });
}

test("the record drawn where a sleeve has no cover is the look's size, with its label and its spindle", async ({
  openBopPage,
}) => {
  const { page } = await openBopPage({ looking: false, song: { artworkUrl: null } });
  const sleeve = (await page.locator(".art").boundingBox())!;
  const [row] = await reds(page, {
    x: sleeve.x,
    y: Math.round(sleeve.y + sleeve.height / 2),
    width: sleeve.width,
    height: 1,
  });
  // From the sleeve's left edge to its middle, where each edge changes light for dark.
  const half = row!.slice(0, Math.round(row!.length / 2));
  const edges = half.flatMap((red, x) => (x > 0 && red < 128 !== half[x - 1]! < 128 ? [x] : []));
  expect(edges.length).toBe(3);
  for (const [index, share] of [EMPTY_SLEEVE.record, EMPTY_SLEEVE.label, EMPTY_SLEEVE.spindle].entries()) {
    expect.soft(Math.abs(edges[index]! - (row!.length * (1 - share)) / 2)).toBeLessThanOrEqual(2);
  }
});

test("the wordmark moves to the top row in the look's time and curve", async ({ openLanding }) => {
  const { page } = await openLanding({ screen: PHONE_WITH_TOUCH, keyboard: true });
  const wordmark = page.locator(".hero .wordmark");
  const rest = (await wordmark.boundingBox())!;
  await page.focus("#url");
  await raiseKeyboard(page);
  const move = await page.locator(".hero").evaluate((hero) =>
    hero.getAnimations({ subtree: true }).map((animation) => {
      const { duration, easing, delay } = animation.effect!.getComputedTiming();
      return { duration, easing: easing!.replaceAll(" ", ""), delay };
    }),
  );
  expect(move.length).toBeGreaterThan(0);
  expect(new Set(move.map((one: object) => JSON.stringify(one)))).toEqual(
    new Set([JSON.stringify({ duration: TIMES.wordmarkMove, easing: CURVES.move, delay: 0 })]),
  );
  await expect.poll(async () => Math.round((await wordmark.boundingBox())!.width)).toBe(MEASURES.wordmarkInTopRow);
  expect((await wordmark.boundingBox())!.y).toBeLessThan(rest.y);
});
