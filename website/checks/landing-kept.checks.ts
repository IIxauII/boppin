import type { BrowserContext, Page } from "@playwright/test";
import { SPOTIFY_LINK, expect, paste, test } from "./pages";

// Playwright's Chromium has no bfcache, so Back can only show what its HTTP cache kept.
test("Back after a paste shows the browser's own copy of the landing page, asking for nothing, and its Paste box takes the next paste", async ({
  openSite,
  site,
}) => {
  const { page, origin, asked } = await openSite({ at: "/", keepsPages: true });
  const { pathname } = new URL(site.PAGE);
  const bopPage = `${origin}${pathname}`;
  const arrival = site.ARRIVAL.replace(new URL(site.ARRIVAL).origin, "");
  await paste(page, SPOTIFY_LINK);
  await expect(page).toHaveURL(bopPage);
  await page.goBack();
  await expect(page).toHaveURL(`${origin}/`);
  const box = await page.inputValue("#url");
  await paste(page, SPOTIFY_LINK);
  await expect(page).toHaveURL(bopPage);
  const onePaste = ["POST /api/v1/bops", `GET ${arrival}`];
  expect({ box, asked }).toEqual({ box: "", asked: ["GET /", ...onePaste, ...onePaste] });
});

async function openLandingFromSettings(page: Page) {
  await page.goto(new URL("/settings", page.url()).href);
  await page.getByRole("link", { name: /^(?:Back|Zurück)$/u }).click();
  await expect(page.locator("#url")).toBeVisible();
  return page.locator("html").getAttribute("lang");
}

// Playwright's own locale holds for a context's whole life, and wins over an extra header.
async function switchToGerman(context: BrowserContext, page: Page) {
  const session = await context.newCDPSession(page);
  const userAgent = await page.evaluate(() => navigator.userAgent);
  await session.send("Emulation.setUserAgentOverride", { userAgent, acceptLanguage: "de" });
}

const landingInFormat = (page: Page, format: string) =>
  page.evaluate(async (Accept) => (await fetch("/", { headers: { Accept } })).headers.get("Content-Type"), format);

test("the browser's own copy of the landing page answers neither for another language nor for its markdown", async ({
  openSite,
}) => {
  const { page, context, asked } = await openSite({ at: "/", keepsPages: true });
  const again = await openLandingFromSettings(page);
  await switchToGerman(context, page);
  const inGerman = await openLandingFromSettings(page);
  const markdown = await landingInFormat(page, "text/markdown");
  const html = await landingInFormat(page, "text/html");
  expect({ again, inGerman, markdown, html, asked }).toEqual({
    again: "en",
    inGerman: "de",
    markdown: "text/markdown; charset=utf-8",
    html: "text/html; charset=utf-8",
    asked: ["GET /", "GET /settings", "GET /settings", "GET /", "GET /", "GET /"],
  });
});
