import type { Page } from "@playwright/test";
import { LANDING, REFUSED, SPOTIFY_LINK, appleState, appleTurnsReal, expect, paste, shownRows, test, typeUntilSuggested } from "./pages";

/** Copy's look, against Share's ink: whether it is filled, as the Maker's is. */
const copyLook = (page: Page) =>
  page.evaluate(() => {
    const copy = document.querySelector(".pass-on [data-copy]")!;
    const ink = getComputedStyle(document.querySelector(".pass-on [data-share]")!).color;
    const style = getComputedStyle(copy);
    return { filled: copy.classList.contains("filled"), inkBackground: style.backgroundColor === ink, clear: style.backgroundColor === "rgba(0, 0, 0, 0)", visible: copy.checkVisibility() };
  });

test("a pasted link ends on its bop page", async ({ openLanding, site }) => {
  const { page, posts, loads, problems } = await openLanding();
  await paste(page, SPOTIFY_LINK);
  await test.step("a pasted link ends on its bop page, opened once, with Copy filled and the address bar showing the plain short link", async () => {
    await expect(page).toHaveURL(site.PAGE);
    await page.waitForLoadState();
    const maker = await copyLook(page);
    expect.soft({ bopPageLoads: loads.filter((url) => url.startsWith(site.PAGE)), filled: maker.filled, inkBackground: maker.inkBackground, visible: maker.visible, posts, problems }).toEqual({ bopPageLoads: [site.ARRIVAL], filled: true, inkBackground: true, visible: true, posts: [{ by: "script", url: SPOTIFY_LINK }], problems: [] });
  });
  await test.step("reloading it shows both buttons outlined", async () => {
    await page.reload();
    const receiver = await copyLook(page);
    expect.soft({ now: page.url(), filled: receiver.filled, clear: receiver.clear, visible: receiver.visible }).toEqual({ now: site.PAGE, filled: false, clear: true, visible: true });
  });
});

test("a picked Suggestion ends on its bop page, opened once, with Copy filled and the plain short link in the address bar", async ({ openLanding, site }) => {
  const { page, posts, loads, problems } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(site.PAGE);
  await page.waitForLoadState();
  const maker = await copyLook(page);
  expect({ bopPageLoads: loads.filter((url) => url.startsWith(site.PAGE)).length, filled: maker.filled, posts, problems }).toEqual({ bopPageLoads: 1, filled: true, posts: [{ by: "script", url: site.SUGGESTED_ROWS[0]!.link }], problems: [] });
});

test("a Maker with a Saved music app stays on the bop page when that music app's real link arrives, which turns its button real", async ({ openLanding, site }) => {
  // Apple Music is saved and has only a search link, so a Receiver would be Auto-opened on its real link arriving.
  const { wire, APPLE_LINK } = site;
  const { page, problems, live } = await openLanding({ cookie: "saved-music-app=apple", socket: (ws) => ws.send(wire.snapshot()) });
  await paste(page, SPOTIFY_LINK);
  await expect(page).toHaveURL(site.PAGE);
  const ws = await live;
  ws.send(wire.found([APPLE_LINK]));
  await appleTurnsReal(page);
  ws.send(wire.done());
  // An Auto-open would leave the page within this.
  await page.waitForTimeout(500);
  const apple = await appleState(page);
  expect({ now: page.url(), search: apple.search, href: apple.href, problems }).toEqual({ now: site.PAGE, search: false, href: APPLE_LINK.url, problems: [] });
});

test("a refused paste", async ({ openLanding }) => {
  const { page, posts, problems } = await openLanding({ answer: "refused" });
  await paste(page, "https://example.com/x");
  await expect(page.locator("#error")).toHaveCount(1);
  await test.step("a refused paste shows its message under the box, read out, with the paste still in the box and the box ready", async () => {
    const shown = await page.evaluate(() => {
      const input = document.getElementById("url") as HTMLInputElement;
      return { error: document.getElementById("error")?.textContent ?? null, role: document.getElementById("error")?.getAttribute("role") ?? null, text: input.value, describedBy: input.getAttribute("aria-describedby"), busy: input.form!.classList.contains("busy"), focus: document.activeElement!.id };
    });
    expect.soft({ shown, now: page.url(), posts: posts.length, problems }).toEqual({ shown: { error: REFUSED, role: "alert", text: "https://example.com/x", describedBy: "error", busy: false, focus: "url" }, now: LANDING, posts: 1, problems: [] });
  });
  await page.keyboard.type("y");
  await test.step("typing takes the message away", async () => {
    expect.soft({ errors: await page.locator("#error").count(), describedBy: await page.locator("#url").getAttribute("aria-describedby") }).toEqual({ errors: 0, describedBy: null });
  });
});

test("without the script a refused paste shows its message under the box, with the paste still in it", async ({ openLanding }) => {
  const { page, posts } = await openLanding({ script: false, answer: "refused" });
  await page.fill("#url", "https://example.com/x");
  await page.keyboard.press("Enter");
  await expect(page.locator("#error")).toHaveText(REFUSED);
  expect({ text: await page.inputValue("#url"), posts }).toEqual({ text: "https://example.com/x", posts: [{ by: "form", url: "https://example.com/x" }] });
});

test("without the script a submitted link ends on its bop page", async ({ openLanding }) => {
  const { page, posts } = await openLanding({ script: false });
  await page.fill("#url", SPOTIFY_LINK);
  await page.keyboard.press("Enter");
  await expect(page.locator("h1.title")).toHaveText("Never Gonna Give You Up");
  expect(posts).toEqual([{ by: "form", url: SPOTIFY_LINK }]);
});

test("back from the bop page shows the paste box empty and ready", async ({ openLanding, site }) => {
  const { page, suggests, problems } = await openLanding();
  await paste(page, SPOTIFY_LINK);
  await expect(page).toHaveURL(site.PAGE);
  await page.waitForLoadState();
  await page.goBack();
  await expect(page).toHaveURL(LANDING);
  await page.waitForLoadState();
  const back = await page.evaluate(() => {
    const input = document.getElementById("url") as HTMLInputElement;
    return { text: input.value, busy: input.form!.classList.contains("busy"), errors: document.querySelectorAll(".error").length };
  });
  await typeUntilSuggested(page, "blinding lig");
  expect({ now: page.url(), back, rows: (await shownRows(page)).length, suggests, problems }).toEqual({ now: LANDING, back: { text: "", busy: false, errors: 0 }, rows: 5, suggests: ["blinding lig"], problems: [] });
});

test("a paste whose post fails is submitted again as a plain form, and ends on the bop page", async ({ openLanding, site }) => {
  const { page, posts } = await openLanding({ answer: "fail-fetch" });
  await paste(page, SPOTIFY_LINK);
  await expect.poll(() => posts).toEqual([{ by: "script", url: SPOTIFY_LINK }, { by: "form", url: SPOTIFY_LINK }]);
  await expect(page).toHaveURL(site.PAGE);
});

test("a picked song whose post fails is submitted as a plain form, with its link put in the box", async ({ openLanding, site }) => {
  const { page, posts } = await openLanding({ answer: "fail-fetch" });
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  const link = site.SUGGESTED_ROWS[0]!.link;
  await expect.poll(() => posts).toEqual([{ by: "script", url: link }, { by: "form", url: link }]);
});
