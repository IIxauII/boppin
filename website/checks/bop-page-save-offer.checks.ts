import type { Cookie, Page } from "@playwright/test";
import { expect, held, test, type Site } from "./pages";

async function answerChange(page: Page, site: Site): Promise<string[]> {
  const asked: string[] = [];
  await page.route("https://boppin.test/change*", async (route) => {
    asked.push(new URL(route.request().url()).search);
    await route.fulfill(
      await site.renderChange(route.request().url(), (await route.request().headerValue("cookie")) ?? null),
    );
  });
  return asked;
}

test("the offer to save a music app", async ({ openBopPage, site }) => {
  const { page, problems } = await openBopPage({ looking: false });
  const asked = await answerChange(page, site);
  const offer = page.locator(".save-offer");
  const shows = async () =>
    (await offer.isVisible())
      ? {
          says: (await offer.locator("p").innerText()).trim(),
          yes: await offer.locator("[data-save-offer-yes]").evaluate((a: HTMLAnchorElement) => a.href),
        }
      : null;
  const want = (name: string, id: string) => ({
    says: `Go straight to ${name} next time? boppin links will skip this page.`,
    yes: `${site.PAGE}?music-app=${id}`,
  });
  const atLoad = await shows();
  await page.click('a.music-app[data-music-app="spotify"]');
  await test.step("a click on a music app's button shows the offer to save that music app, hidden until then, with Yes as the link that saves it", async () => {
    expect.soft({ atLoad, spotify: await shows() }).toEqual({ atLoad: null, spotify: want("Spotify", "spotify") });
  });
  await test.step("showing it, the page remembers in the Saved music app's cookie that it asked", async () => {
    await expect.poll(() => asked).toEqual(["?asked=1"]);
    const cookies = await page.context().cookies();
    expect
      .soft(
        cookies
          .filter((cookie: Readonly<Cookie>) => cookie.name === "saved-music-app")
          .map((cookie: Readonly<Cookie>) => cookie.value),
      )
      .toEqual(["asked"]);
  });
  await test.step('a click on another music app\'s button leaves the offer with the first, and "Not now" hides it', async () => {
    await page.click('a.music-app[data-music-app="deezer"]');
    const afterDeezer = await shows();
    await page.click("[data-save-offer-no]");
    expect
      .soft({ afterDeezer, dismissed: await shows() })
      .toEqual({ afterDeezer: want("Spotify", "spotify"), dismissed: null });
  });
  await test.step("once it went, a click on a music app's button offers nothing again, and the page asked once", async () => {
    await page.click('a.music-app[data-music-app="spotify"]');
    expect.soft({ again: await shows(), asked, problems }).toEqual({ again: null, asked: ["?asked=1"], problems: [] });
  });
});

test("Yes drops the page's note that it asked while that is still on its way, so it can't replace the music app saved", async ({
  openBopPage,
}) => {
  const { page } = await openBopPage({ looking: false });
  const answer = held();
  await page.route("https://boppin.test/change*", async (route) => {
    await answer.until;
    await route.fulfill({ status: 204 }).catch(() => {});
  });
  const dropped: string[] = [];
  page.on("requestfailed", (request) => dropped.push(new URL(request.url()).search));
  const asks = page.waitForRequest("https://boppin.test/change?asked=1");
  await page.click('a.music-app[data-music-app="spotify"]');
  await asks;
  // Yes stays on the page here, so only the page itself can have dropped the request.
  await page.evaluate(() => {
    document.addEventListener("click", (event) => {
      event.preventDefault();
    });
  });
  await page.click("[data-save-offer-yes]");
  await expect.poll(() => dropped).toEqual(["?asked=1"]);
  answer.release();
});

test("with a music app saved, a click on any music app's button offers nothing", async ({ openBopPage }) => {
  // Tidal has only a search link here, so the page isn't Auto-opened.
  const { page } = await openBopPage({ looking: false, cookie: "saved-music-app=tidal" });
  await page.click('a.music-app[data-music-app="tidal"]');
  const onSaved = await page.locator(".save-offer").isVisible();
  await page.click('a.music-app[data-music-app="spotify"]');
  expect({ onSaved, onAnother: await page.locator(".save-offer").isVisible() }).toEqual({
    onSaved: false,
    onAnother: false,
  });
});

test("once boppin.de asked, a later bop page never offers again", async ({ openBopPage }) => {
  const { page } = await openBopPage({ looking: false, cookie: "saved-music-app=asked" });
  await page.click('a.music-app[data-music-app="spotify"]');
  expect(await page.locator(".save-offer").count()).toBe(0);
});

test("with the page's script blocked the offer to save a music app never shows", async ({ openBopPage }) => {
  const { page } = await openBopPage({ looking: false, script: false });
  await page.click('a.music-app[data-music-app="spotify"]');
  expect(await page.locator(".save-offer").isVisible()).toBe(false);
});
