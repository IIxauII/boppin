import { DESKTOP, PHONE, expect, test } from "./pages";
import type { Page } from "@playwright/test";

const OPEN_LINKS_IN = ".open-links";
const firstRowNames = (page: Page) => page.locator(`${OPEN_LINKS_IN} summary .value`);
const choice = (page: Page, name: string) => page.locator(`${OPEN_LINKS_IN} ul`).getByRole("link", { name, exact: true });
const ticked = (page: Page) => page.locator(`${OPEN_LINKS_IN} a[aria-current="true"]:has(.tick) .name`);

for (const viewport of [PHONE, DESKTOP]) {
  test(`the landing page's gear at ${viewport.width} × ${viewport.height} is a link named Settings, top right over the record, and leads to Settings`, async ({ openSite }) => {
    const { page, origin } = await openSite({ at: "/", viewport });
    const gear = page.getByRole("link", { name: "Settings", exact: true });
    await expect(gear).toBeVisible();
    await expect(gear).toHaveAttribute("title", "Settings");
    expect(await page.locator("footer").count()).toBe(0);

    const box = (await gear.boundingBox())!;
    const inset = viewport === DESKTOP ? 24 : 16;
    expect({ right: Math.round(viewport.width - box.x - box.width), top: Math.round(box.y) }).toEqual({ right: inset, top: inset });
    // Nothing covers it, the record included: a tap at its middle lands on it.
    const atMiddle = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("a")?.getAttribute("href"), { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    expect(atMiddle).toBe("/settings");

    await gear.click();
    await expect(page).toHaveURL(`${origin}/settings`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings");
  });
}

test("without a script, Open links in unfolds in place, and a first Saved music app is saved there", async ({ openSite }) => {
  const { page, origin, savedMusicApp } = await openSite({ script: false });
  await expect(firstRowNames(page)).toHaveText("Ask each time");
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
    await expect(firstRowNames(page)).toHaveText("Deezer");
    await expect(choice(page, "Deezer")).toBeHidden();
    expect(await page.locator(".notice").count()).toBe(0);
    expect(await savedMusicApp()).toBe("deezer");
  });
});

test("a pick replaces the Saved music app, and the list ticks it", async ({ openSite }) => {
  const { page, origin, savedMusicApp } = await openSite({ script: false, savedMusicApp: "spotify" });
  await expect(firstRowNames(page)).toHaveText("Spotify");
  await page.locator(`${OPEN_LINKS_IN} summary`).click();
  await expect(ticked(page)).toHaveText(["Spotify"]);
  await choice(page, "Apple Music").click();
  await expect(page).toHaveURL(`${origin}/settings`);
  await expect(firstRowNames(page)).toHaveText("Apple Music");
  expect(await savedMusicApp()).toBe("apple");
  await page.locator(`${OPEN_LINKS_IN} summary`).click();
  await expect(ticked(page)).toHaveText(["Apple Music"]);
});

test("Ask each time clears the Saved music app, and the first row says Ask each time", async ({ openSite }) => {
  const { page, origin, savedMusicApp } = await openSite({ script: false, savedMusicApp: "tidal" });
  await page.locator(`${OPEN_LINKS_IN} summary`).click();
  await choice(page, "Ask each time").click();
  await expect(page).toHaveURL(`${origin}/settings`);
  await expect(firstRowNames(page)).toHaveText("Ask each time");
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
