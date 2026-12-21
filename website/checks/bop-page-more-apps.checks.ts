import type { Page } from "@playwright/test";
import { MEASURES } from "../src/rules/look";
import { expect, test } from "./pages";

const order = (page: Page) =>
  page
    .locator("a.music-app")
    .evaluateAll((all: readonly HTMLElement[]) => all.map((a) => a.dataset.musicApp).join(" "));
const buttonStyles = (page: Page) =>
  page.locator("a.music-app").evaluateAll(
    (all: readonly HTMLElement[]) =>
      new Set(
        all.map((a) => {
          const s = getComputedStyle(a);
          return [
            s.borderTopStyle,
            s.borderTopWidth,
            s.borderTopColor,
            s.color,
            s.opacity,
            s.fontWeight,
            a.getBoundingClientRect().height,
          ].join("|");
        }),
      ).size,
  );

test('from Germany, the look finds a link for a music app behind "More apps"', async ({ openBopPage, site }) => {
  const { wire, TIDAL_LINK } = site;
  const { page, problems, live } = await openBopPage({ country: "DE" });
  const before = await order(page);
  const tidal = page.locator('a.music-app[data-music-app="tidal"]');
  const moreApps = page.locator("details.more summary");
  await test.step('from Germany five music apps show and the rest are behind a closed "More apps"', async () => {
    expect.soft(before).toBe("spotify youtube amazon apple deezer tidal soundcloud qobuz audiomack bandcamp qqmusic");
    expect.soft(await page.locator("a.music-app:visible").count()).toBe(5);
    expect.soft(await tidal.isVisible()).toBe(false);
  });
  await test.step('"More apps" says how many it holds', async () => {
    expect.soft((await moreApps.innerText()).replaceAll(/\s+/gu, " ").trim()).toBe("More apps 6");
  });

  (await live).send(wire.found([TIDAL_LINK]));
  await test.step('a real link swaps into a button behind the closed "More apps", and nothing is reordered', async () => {
    await expect.soft(tidal).toHaveAttribute("href", TIDAL_LINK.url);
    expect.soft(await tidal.isVisible()).toBe(false);
    expect.soft(await order(page)).toBe(before);
    expect.soft(problems).toEqual([]);
  });
  await moreApps.click();
  await test.step("opened, it shows the found link as a real one", async () => {
    expect.soft(await tidal.isVisible()).toBe(true);
    expect.soft(await page.getByRole("link", { name: "Open in Tidal", exact: true }).count()).toBe(1);
  });
  await test.step('the swapped row still shows TIDAL\'s diamond and the name "Tidal"', async () => {
    expect.soft(await tidal.locator("svg.ic").isVisible()).toBe(true);
    expect.soft(await tidal.locator(".name").textContent()).toBe("Open in Tidal");
  });
});

for (const [colorScheme, ink] of [
  ["light", "rgb(0, 0, 0)"],
  ["dark", "rgb(255, 255, 255)"],
] as const) {
  test(`${colorScheme}: TIDAL's row behind "More apps"`, async ({ openBopPage }) => {
    const { page } = await openBopPage({ country: "DE", looking: false, colorScheme });
    await page.locator("details.more summary").click();
    await test.step(`${colorScheme}: TIDAL's diamond is ${ink}, its name in the same font as Spotify's, on a row as tall as the others`, async () => {
      const row = await page.locator('a.music-app[data-music-app="tidal"]').evaluate((a) => {
        const spotify = document.querySelector('a.music-app[data-music-app="spotify"]')!;
        const [font, spotifyFont] = [a, spotify]
          .map((musicApp) => getComputedStyle(musicApp.querySelector(".name")!))
          .map((style) => [style.fontFamily, style.fontSize, style.fontWeight, style.color].join(" "));
        return {
          fill: getComputedStyle(a.querySelector("svg.ic path")!).fill,
          font,
          spotifyFont,
          height: a.getBoundingClientRect().height,
          spotify: spotify.getBoundingClientRect().height,
        };
      });
      expect.soft(row.fill).toBe(ink);
      expect.soft(row.font).toBe(row.spotifyFont);
      expect.soft(row.height).toBe(row.spotify);
    });
    await test.step(`${colorScheme}: a Tidal search link is named "Tidal search"`, async () => {
      expect.soft(await page.getByRole("link", { name: "Tidal search", exact: true }).count()).toBe(1);
    });
    await test.step(`${colorScheme}: "More apps" stacks TIDAL's mark like any other, its diamond ${ink}`, async () => {
      const stack = await page
        .locator("details.more .stack > span")
        .evaluateAll((all: readonly HTMLElement[]) => all.map((span) => span.getAttribute("class")).join(" "));
      expect.soft(stack).toBe("music-app-tidal music-app-soundcloud music-app-qobuz music-app-audiomack");
      const fill = await page
        .locator("details.more .stack .music-app-tidal svg.ic path")
        .first()
        .evaluate((path) => getComputedStyle(path).fill);
      expect.soft(fill).toBe(ink);
    });
  });
}

test('the marks in "More apps" start in line with the music apps\' marks above, each over the one before', async ({
  openBopPage,
}) => {
  const { page } = await openBopPage({ country: "DE", looking: false });
  const marks = (selector: string) =>
    page
      .locator(selector)
      .evaluateAll((all: readonly HTMLElement[]) =>
        all.map((mark) => mark.getBoundingClientRect()).map(({ left, width }: Readonly<DOMRect>) => ({ left, width })),
      );
  const [above] = await marks("a.music-app:visible .ic");
  const step = MEASURES.moreAppsMark - MEASURES.moreAppsMarkOverlap;
  expect(await marks("details.more .stack .ic")).toEqual(
    [0, 1, 2, 3].map((index) => ({
      left: above!.left + MEASURES.moreAppsStackInset + index * step,
      width: MEASURES.moreAppsMark,
    })),
  );
});

test('"More apps" without the page\'s script', async ({ openBopPage }) => {
  const { page } = await openBopPage({ country: "DE", script: false, looking: false });
  const hidden = page.locator('a.music-app[data-music-app="soundcloud"]');
  const moreApps = page.locator("details.more summary");
  const closed = !(await hidden.isVisible());
  await moreApps.click();
  await test.step('"More apps" opens with the page\'s script blocked', async () => {
    expect.soft(closed).toBe(true);
    expect.soft(await hidden.isVisible()).toBe(true);
    expect.soft(await page.locator("a.music-app:visible").count()).toBe(11);
  });
  await test.step('every button has the same border, colour, weight and height, behind "More apps" too', async () => {
    expect.soft(await buttonStyles(page)).toBe(1);
  });
  await moreApps.press("Enter");
  await test.step("and closes again from the keyboard", async () => {
    expect.soft(await hidden.isVisible()).toBe(false);
  });
});

test("the Saved music app is first, with no tag beside its name", async ({ openBopPage }) => {
  const { page } = await openBopPage({ country: "DE", cookie: "saved-music-app=tidal", looking: false });
  const first = page.locator("a.music-app").first();
  expect({
    first: await first.getAttribute("data-music-app"),
    tags: await page.locator(".music-app .tag").count(),
  }).toEqual({ first: "tidal", tags: 0 });
});
