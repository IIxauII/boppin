import type { Page } from "@playwright/test";
import { expect, test } from "./pages";

const styledByItsNonce = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).margin === "0px" && document.styleSheets.length === 1);

test("Settings leads to the privacy page, whose links stand apart from the words around them, and whose foot leads back to the landing page", async ({
  openSite,
}) => {
  const { page, origin } = await openSite();
  await page.getByRole("link", { name: "Privacy and terms" }).click();
  await expect(page).toHaveURL(`${origin}/privacy`);
  expect(await styledByItsNonce(page)).toBe(true);
  await expect(page.locator("#contact + p")).toHaveText(
    /^Write to boppin@boppin\.de\. Bugs can also go to boppin's public issue list on GitHub\.$/u,
  );
  await page.getByRole("contentinfo").getByRole("link", { name: "Share a bop" }).click();
  await expect(page).toHaveURL(`${origin}/`);
});

test("the support page shows each of its parts in the reader's language", async ({ openSite }) => {
  const { page } = await openSite({ at: "/support", locale: "de-DE" });
  expect(await styledByItsNonce(page)).toBe(true);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hilfe");
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(4);
  await expect(page.locator("#contact + p")).toContainText("Schreib an boppin@boppin.de");
});

test("an address that doesn't exist shows its message and the record, and leads on to the landing page", async ({
  openSite,
}) => {
  const { page, origin } = await openSite({ at: "/nothing-here" });
  expect(await styledByItsNonce(page)).toBe(true);
  await expect(page.locator("main > p")).toHaveText("That page doesn't exist.");
  await expect(page.locator(".deck .disc")).toBeVisible();
  await page.getByRole("link", { name: "Convert a song link" }).click();
  await expect(page).toHaveURL(`${origin}/`);
});
