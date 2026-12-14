import { DESKTOP, PHONE, expect, test } from "./pages";
import type { Locator, Page } from "@playwright/test";

const OPEN_LINKS_IN = ".open-links";
const firstRowSays = (page: Page) => page.locator(`${OPEN_LINKS_IN} summary .value`);
const choice = (page: Page, name: string) => page.locator(`${OPEN_LINKS_IN} ul`).getByRole("link", { name, exact: true });
const ticked = (page: Page) => page.locator(`${OPEN_LINKS_IN} a[aria-current="true"]:has(.tick) .name`);

/** What the Settings button draws: the faders are three caps at different heights, each on its own stroke. */
const drawing = (button: Locator) =>
  button.evaluate((a) => {
    const svg = a.querySelector("svg")!;
    const box = svg.getBoundingClientRect();
    const caps = [...svg.querySelectorAll("rect")].map((cap) => cap.getBoundingClientRect());
    return {
      size: [Math.round(box.width), Math.round(box.height)],
      caps: caps.length,
      capsAtDifferentHeights: new Set(caps.map((cap) => Math.round(cap.y))).size === caps.length,
      strokes: svg.querySelectorAll("path").length,
      button: [Math.round(a.getBoundingClientRect().width), Math.round(a.getBoundingClientRect().height)],
    };
  });

for (const viewport of [PHONE, DESKTOP]) {
  test(`the landing page's Settings button at ${viewport.width} × ${viewport.height} is a link named Settings that draws the faders, top right over the record, and leads to Settings`, async ({ openSite }) => {
    const { page, origin } = await openSite({ at: "/", viewport });
    const button = page.getByRole("link", { name: "Settings", exact: true });
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute("title", "Settings");
    expect(await page.locator("footer").count()).toBe(0);
    expect(await drawing(button)).toEqual({ size: [21, 21], caps: 3, capsAtDifferentHeights: true, strokes: 1, button: [44, 44] });

    const box = (await button.boundingBox())!;
    const inset = viewport === DESKTOP ? 24 : 16;
    expect({ right: Math.round(viewport.width - box.x - box.width), top: Math.round(box.y) }).toEqual({ right: inset, top: inset });
    // Nothing covers it, the record included: a tap at its middle lands on it.
    const atMiddle = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("a")?.getAttribute("href"), { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    expect(atMiddle).toBe("/settings");

    await button.click();
    await expect(page).toHaveURL(`${origin}/settings`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings");
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`in ${colorScheme} mode the faders are drawn in the page's text colour on the page's solid fill`, async ({ openLanding }) => {
    const { page } = await openLanding({ colorScheme, viewport: DESKTOP });
    const colours = await page.getByRole("link", { name: "Settings", exact: true }).evaluate((a) => ({
      stroke: getComputedStyle(a.querySelector("svg")!).color,
      fill: getComputedStyle(a).backgroundColor,
      pageText: getComputedStyle(document.body).color,
      pageFill: getComputedStyle(document.body).backgroundColor,
    }));
    expect(colours).toEqual({ stroke: colours.pageText, fill: colours.pageFill, pageText: colorScheme === "light" ? "rgb(0, 0, 0)" : "rgb(255, 255, 255)", pageFill: colorScheme === "light" ? "rgb(255, 255, 255)" : "rgb(0, 0, 0)" });
  });
}

test("Settings shows no title: its level-one heading Settings is there for a screen reader, and the first group starts right under the ‹", async ({ openSite }) => {
  const { page } = await openSite({ script: false });
  await expect(page).toHaveTitle("Settings · boppin");
  const heading = page.getByRole("heading", { level: 1, name: "Settings", exact: true });
  await expect(heading).toHaveCount(1);
  expect(await heading.evaluate((h) => { const box = h.getBoundingClientRect(); return box.width <= 1 && box.height <= 1; })).toBe(true);

  const back = (await page.getByRole("link", { name: "Back", exact: true }).boundingBox())!;
  const firstGroup = (await page.locator(".settings .group").first().boundingBox())!;
  expect(firstGroup.y - (back.y + back.height)).toBeGreaterThanOrEqual(0);
  expect(firstGroup.y - (back.y + back.height)).toBeLessThanOrEqual(24);
});

test("without a script, Open links in unfolds in place, and a first Saved music app is saved there", async ({ openSite }) => {
  const { page, origin, savedMusicApp } = await openSite({ script: false });
  await expect(firstRowSays(page)).toHaveText("Ask each time");
  await expect(choice(page, "Deezer")).toBeHidden();

  await test.step("the row unfolds the list under it, Ask each time first and ticked, every music app with its mark", async () => {
    const privacyBefore = (await page.getByRole("link", { name: "Privacy policy and terms" }).boundingBox())!.y;
    await page.locator(`${OPEN_LINKS_IN} summary`).click();
    await expect(choice(page, "Deezer")).toBeVisible();
    expect(await page.locator(`${OPEN_LINKS_IN} ul .name`).first().textContent()).toBe("Ask each time");
    await expect(ticked(page)).toHaveText(["Ask each time"]);
    expect(await page.locator(`${OPEN_LINKS_IN} ul svg.ic`).count()).toBe(11);
    // In place: it pushes the rows under it down instead of floating over them.
    expect((await page.getByRole("link", { name: "Privacy policy and terms" }).boundingBox())!.y).toBeGreaterThan(privacyBefore);
  });

  await test.step("a pick saves it and comes back to Settings, folded, the first row naming it", async () => {
    await choice(page, "Deezer").click();
    await expect(page).toHaveURL(`${origin}/settings`);
    await expect(firstRowSays(page)).toHaveText("Deezer");
    await expect(choice(page, "Deezer")).toBeHidden();
    expect(await page.locator(".notice").count()).toBe(0);
    expect(await savedMusicApp()).toBe("deezer");
  });
});

test("a pick replaces the Saved music app, and the list ticks it", async ({ openSite }) => {
  const { page, origin, savedMusicApp } = await openSite({ script: false, savedMusicApp: "spotify" });
  await expect(firstRowSays(page)).toHaveText("Spotify");
  await page.locator(`${OPEN_LINKS_IN} summary`).click();
  await expect(ticked(page)).toHaveText(["Spotify"]);
  await choice(page, "Apple Music").click();
  await expect(page).toHaveURL(`${origin}/settings`);
  await expect(firstRowSays(page)).toHaveText("Apple Music");
  expect(await savedMusicApp()).toBe("apple");
  await page.locator(`${OPEN_LINKS_IN} summary`).click();
  await expect(ticked(page)).toHaveText(["Apple Music"]);
});

test("Ask each time clears the Saved music app, and the first row says Ask each time", async ({ openSite }) => {
  const { page, origin, savedMusicApp } = await openSite({ script: false, savedMusicApp: "tidal" });
  await page.locator(`${OPEN_LINKS_IN} summary`).click();
  await choice(page, "Ask each time").click();
  await expect(page).toHaveURL(`${origin}/settings`);
  await expect(firstRowSays(page)).toHaveText("Ask each time");
  expect(await savedMusicApp()).toBeNull();
});

test("the ‹ is a link named Back that leads to the landing page, also when Settings was opened by its address", async ({ openSite }) => {
  const { page, origin } = await openSite({ script: false });
  const back = page.getByRole("link", { name: "Back", exact: true });
  await expect(back).toHaveAttribute("title", "Back");
  await back.click();
  await expect(page).toHaveURL(`${origin}/`);
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toBeVisible();
});
