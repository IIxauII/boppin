import { expect, test } from "./pages";

test("the offer to save a music app", async ({ openBopPage, site }) => {
  const { page, problems } = await openBopPage({ looking: false });
  const offer = page.locator(".save-offer");
  const shows = async () => ((await offer.isVisible()) ? { says: (await offer.locator("p").innerText()).trim(), yes: await offer.locator("[data-save-offer-yes]").evaluate((a: HTMLAnchorElement) => a.href) } : null);
  const want = (name: string, id: string) => ({ says: `Go straight to ${name} next time? boppin links will skip this page.`, yes: `${site.PAGE}?music-app=${id}` });
  const atLoad = await shows();
  await page.click('a.music-app[data-music-app="spotify"]');
  await test.step("a click on a music app's button shows the offer to save that music app, hidden until then, with Yes as the link that saves it", async () => {
    expect.soft({ atLoad, spotify: await shows() }).toEqual({ atLoad: null, spotify: want("Spotify", "spotify") });
  });
  await test.step('a click on another music app\'s button moves the offer to that music app, and "Not now" hides it', async () => {
    await page.click('a.music-app[data-music-app="deezer"]');
    const deezer = await shows();
    await page.click("[data-save-offer-no]");
    expect.soft({ deezer, dismissed: await shows(), problems }).toEqual({ deezer: want("Deezer", "deezer"), dismissed: null, problems: [] });
  });
});

test("a click on the Saved music app's own button offers nothing, and one on another music app's offers to save that one", async ({ openBopPage }) => {
  // Tidal has only a search link here, so the page shows and is not Auto-opened.
  const { page } = await openBopPage({ looking: false, cookie: "saved-music-app=tidal" });
  await page.click('a.music-app[data-music-app="tidal"]');
  const onSaved = await page.locator(".save-offer").isVisible();
  await page.click('a.music-app[data-music-app="spotify"]');
  expect({ onSaved, name: await page.locator(".save-offer [data-save-offer-name]").innerText(), shown: await page.locator(".save-offer").isVisible() }).toEqual({ onSaved: false, name: "Spotify", shown: true });
});

test("with the page's script blocked the offer to save a music app never shows", async ({ openBopPage }) => {
  const { page } = await openBopPage({ looking: false, script: false });
  await page.click('a.music-app[data-music-app="spotify"]');
  expect(await page.locator(".save-offer").isVisible()).toBe(false);
});
