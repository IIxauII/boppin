import type { BrowserContext, Page } from "@playwright/test";
import { MEASURES } from "../src/rules/look";
import {
  CLIPBOARD_ALLOWED,
  COPY_LINK,
  SHARE,
  clipboard,
  expect,
  installClock,
  stopClock,
  test,
  shareSheet,
} from "./pages";

const HEADLINE = "Never Gonna Give You Up – Rick Astley";
const noShareSheet = (context: BrowserContext) =>
  context.addInitScript(() => {
    delete (Navigator.prototype as Partial<Navigator>).share;
  });
const clockAndShareSheet = async (context: BrowserContext) => {
  await installClock(context);
  await shareSheet(context);
};
const copySaid = (page: Page) => page.locator("#copy-said");
const coverSaid = (page: Page) => page.locator(".cover .copied");
const sleeveBubblePlace = (page: Page) =>
  coverSaid(page).evaluate(async (said) => {
    await Promise.all(said.getAnimations().map((animation) => animation.finished.catch(() => {})));
    const at = said.getBoundingClientRect();
    const sleeve = document.querySelector(".cover .art")!.getBoundingClientRect();
    return {
      below: at.top >= sleeve.bottom,
      gap: Math.round(at.top - sleeve.bottom),
      centered: Math.abs(at.left + at.width / 2 - (sleeve.left + sleeve.width / 2)) <= 1,
      inView: at.left >= 0 && at.right <= innerWidth && at.bottom <= innerHeight,
    };
  });
const recordIsOut = (page: Page) => page.locator(".cover").evaluate((cover) => cover.classList.contains("spinning"));

test('Copy and Share are buttons named "Copy link" and "Share", and "Copied" shows in a bubble just above Copy, in a status region', async ({
  openBopPage,
}) => {
  const { page, problems } = await openBopPage({
    looking: false,
    permissions: CLIPBOARD_ALLOWED,
    beforeLoad: clockAndShareSheet,
  });
  await stopClock(page);
  const named = {
    copy: await page.getByRole("button", { name: "Copy link", exact: true }).count(),
    share: await page.getByRole("button", { name: "Share", exact: true }).count(),
  };
  await page.click(COPY_LINK);
  await expect(copySaid(page)).toHaveText("Copied");
  const status = await page.getByRole("status").filter({ hasText: "Copied" }).count();
  const bubble = await copySaid(page).evaluate((said, copySelector) => {
    const at = said.getBoundingClientRect();
    const copy = document.querySelector(copySelector)!.getBoundingClientRect();
    return {
      above: at.bottom <= copy.top,
      gap: Math.round(copy.top - at.bottom),
      rightEdge: Math.round(copy.right - at.right),
      inView: at.left >= 0 && at.right <= innerWidth && at.top >= 0,
    };
  }, COPY_LINK);
  expect({ named, status, problems }).toEqual({ named: { copy: 1, share: 1 }, status: 1, problems: [] });
  expect(bubble).toMatchObject({ above: true, rightEdge: 0, inView: true });
  expect(bubble.gap).toBeLessThanOrEqual(12);
});

test("where the browser can share, Share shows and hands the share sheet the song's headline and the short link, and a closed share sheet is no error", async ({
  openBopPage,
  site,
}) => {
  const { page, problems } = await openBopPage({ looking: false, beforeLoad: shareSheet });
  const shown = await page.locator(SHARE).isVisible();
  await page.click(SHARE);
  await expect.poll(() => page.evaluate(() => window.shared)).toEqual({ title: HEADLINE, url: site.PAGE });
  await page.waitForTimeout(100);
  expect({ shown, problems }).toEqual({ shown: true, problems: [] });
});

test("where the browser can't share, Copy shows and Share stays hidden", async ({ openBopPage }) => {
  const { page } = await openBopPage({ looking: false, beforeLoad: noShareSheet });
  expect(await page.locator(COPY_LINK).isVisible()).toBe(true);
  expect(await page.locator(SHARE).count()).toBe(1);
  expect(await page.locator(SHARE).isVisible()).toBe(false);
});

test("with the page's script blocked neither Copy nor Share shows", async ({ openBopPage }) => {
  const { page } = await openBopPage({ looking: false, script: false });
  expect(await page.locator(".pass-on button").count()).toBe(2);
  expect(await page.locator(".pass-on button:visible").count()).toBe(0);
});

test("Tab reaches Copy, then Share, and each shows a focus ring", async ({ openBopPage }) => {
  const { page } = await openBopPage({ looking: false, beforeLoad: shareSheet });
  const walk = [];
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(() => {
      const element = document.activeElement!;
      const style = getComputedStyle(element);
      return {
        name: element.getAttribute("aria-label"),
        outline: `${style.outlineStyle} ${style.outlineWidth}`,
      } as const;
    });
    walk.push(focus);
    if (focus.name === "Share") break;
  }
  expect(
    walk.filter((step) => step.name !== null && step.name !== ""),
    JSON.stringify(walk),
  ).toEqual([
    { name: "Copy link", outline: "solid 2px" },
    { name: "Share", outline: "solid 2px" },
  ]);
});

for (const [colorScheme, ink, paper] of [
  ["light", "rgb(0, 0, 0)", "rgb(255, 255, 255)"],
  ["dark", "rgb(255, 255, 255)", "rgb(0, 0, 0)"],
] as const) {
  test(`${colorScheme}: both buttons are outlined with their icon in the page's ink, and "Copied" is paper on ink`, async ({
    openBopPage,
  }) => {
    const { page } = await openBopPage({
      looking: false,
      colorScheme,
      permissions: CLIPBOARD_ALLOWED,
      beforeLoad: clockAndShareSheet,
    });
    await stopClock(page);
    const style = (selector: string) =>
      page.locator(selector).evaluate((element) => {
        const s = getComputedStyle(element);
        return {
          color: s.color,
          background: s.backgroundColor,
          border: s.borderTopStyle,
          borderColor: s.borderTopColor,
        };
      });
    // Read before the click, which leaves the pointer over Copy.
    const buttons = [await style(COPY_LINK), await style(SHARE)];
    await page.click(COPY_LINK);
    await expect(copySaid(page)).toHaveText("Copied");
    const said = await style("#copy-said");
    const TRANSPARENT = "rgba(0, 0, 0, 0)";
    for (const button of buttons) {
      expect(button).toMatchObject({ color: ink, background: TRANSPARENT, border: "solid" });
      expect(button.borderColor).not.toBe(TRANSPARENT);
    }
    expect(said).toMatchObject({ color: paper, background: ink });
  });
}

test('"Copy link" says "Copied" for 1.6 s', async ({ openBopPage, site }) => {
  const { page, problems } = await openBopPage({
    looking: false,
    permissions: CLIPBOARD_ALLOWED,
    beforeLoad: installClock,
  });
  await stopClock(page);
  const said = copySaid(page);
  await test.step('"Copy link" copies the short link and says "Copied" for 1.6 s', async () => {
    await page.click(COPY_LINK);
    await expect(said).toHaveText("Copied");
    const copied = await clipboard(page);
    await page.clock.runFor(1500);
    const stillSaid = await said.textContent();
    await page.clock.runFor(200);
    expect
      .soft({ copied, stillSaid, after: await said.textContent(), problems })
      .toEqual({ copied: site.PAGE, stillSaid: "Copied", after: "", problems: [] });
  });
  await test.step('a second copy while "Copied" shows starts the 1.6 s again, and the bubble still goes', async () => {
    await page.click(COPY_LINK);
    await expect(said).toHaveText("Copied");
    await page.clock.runFor(1000);
    // "Copied" already shows, so the clipboard is what tells that the second copy, and its flash, are done.
    await page.evaluate(() => navigator.clipboard.writeText("something else"));
    await page.click(COPY_LINK);
    await expect.poll(() => clipboard(page)).toBe(site.PAGE);
    await page.clock.runFor(1000);
    const restarted = await said.textContent();
    await page.clock.runFor(700);
    expect.soft({ restarted, after: await said.textContent() }).toEqual({ restarted: "Copied", after: "" });
  });
});

test('a click on the cover copies the short link, says "Copied" centered below the sleeve for 1.6 s, and slides the record out; a second click slides it back', async ({
  openBopPage,
  site,
}) => {
  const { page } = await openBopPage({ looking: false, permissions: CLIPBOARD_ALLOWED, beforeLoad: installClock });
  await stopClock(page);
  const before = { says: await coverSaid(page).textContent(), out: await recordIsOut(page) };
  await page.click(".cover");
  await expect(coverSaid(page)).toHaveText("Copied");
  const bubble = await sleeveBubblePlace(page);
  const during = { copied: await clipboard(page), out: await recordIsOut(page) };
  await page.clock.runFor(1700);
  const after = await coverSaid(page).textContent();
  await page.click(".cover");
  expect({ before, during, after, outAgain: await recordIsOut(page) }).toEqual({
    before: { says: "", out: false },
    during: { copied: site.PAGE, out: true },
    after: "",
    outAgain: false,
  });
  expect(bubble).toEqual({ below: true, gap: MEASURES.copiedBelowSleeve, centered: true, inView: true });
});

const refuseCopies = (context: BrowserContext) =>
  context.addInitScript(() => {
    Clipboard.prototype.writeText = () => Promise.reject(new Error("refused"));
  });

test('a copy the browser refuses says "Couldn\'t copy" centered below the sleeve and at the Copy button, then both go, with no error', async ({
  openBopPage,
}) => {
  const { page, problems } = await openBopPage({
    looking: false,
    beforeLoad: async (context) => {
      await installClock(context);
      await refuseCopies(context);
    },
  });
  await stopClock(page);
  await page.click(".cover");
  await expect(coverSaid(page)).toHaveText("Couldn't copy");
  const bubble = await sleeveBubblePlace(page);
  await page.click(COPY_LINK);
  await expect(copySaid(page)).toHaveText("Couldn't copy");
  await page.clock.runFor(1700);
  expect({ cover: await coverSaid(page).textContent(), button: await copySaid(page).textContent(), problems }).toEqual({
    cover: "",
    button: "",
    problems: [],
  });
  expect(bubble).toEqual({ below: true, gap: MEASURES.copiedBelowSleeve, centered: true, inView: true });
});

// An old browser, or a page not served over https, has no navigator.clipboard.
const noClipboardApi = (context: BrowserContext) =>
  context.addInitScript(() => {
    window.realClipboard = navigator.clipboard;
    Object.defineProperty(Navigator.prototype, "clipboard", { value: undefined });
  });

test("without the clipboard API the copy still works, and leaves nothing behind in the page", async ({
  openBopPage,
  site,
}) => {
  const { page, problems } = await openBopPage({
    looking: false,
    permissions: CLIPBOARD_ALLOWED,
    beforeLoad: async (context) => {
      await installClock(context);
      await noClipboardApi(context);
    },
  });
  await stopClock(page);
  await page.evaluate(() => window.realClipboard.writeText("something else"));
  await page.click(COPY_LINK);
  await expect(copySaid(page)).toHaveText("Copied");
  const state = await page.evaluate(async () => ({
    copied: await window.realClipboard.readText(),
    textareas: document.querySelectorAll("textarea").length,
  }));
  expect({ ...state, problems }).toEqual({ copied: site.PAGE, textareas: 0, problems: [] });
});
