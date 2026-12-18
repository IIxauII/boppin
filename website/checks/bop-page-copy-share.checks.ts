import type { BrowserContext, Page } from "@playwright/test";
import {
  CLIPBOARD_ALLOWED,
  COPY_LINK,
  PHONE_AND_DESKTOP,
  SHARE,
  clipboard,
  expect,
  installClock,
  stopClock,
  test,
} from "./pages";
import type { Song } from "./render";

const ALBUM = "Whenever You Need Somebody";
const HEADLINE = "Never Gonna Give You Up – Rick Astley";
// Chromium on Linux has no share sheet, so one is put in where a check needs it.
const shareSheet = (context: BrowserContext) =>
  context.addInitScript(() => {
    Navigator.prototype.share = function (data) {
      window.shared = data;
      return Promise.reject(new DOMException("closed", "AbortError"));
    };
  });
const noShareSheet = (context: BrowserContext) =>
  context.addInitScript(() => {
    delete (Navigator.prototype as Partial<Navigator>).share;
  });
const clockAndShareSheet = async (context: BrowserContext) => {
  await installClock(context);
  await shareSheet(context);
};
const firstMusicAppTop = (page: Page) =>
  page
    .locator("a.music-app")
    .first()
    .evaluate((a) => Math.round(a.getBoundingClientRect().top));
const copySaid = (page: Page) => page.locator("#copy-said");
const coverSaid = (page: Page) => page.locator(".cover .copied");
const recordIsOut = (page: Page) => page.locator(".cover").evaluate((cover) => cover.classList.contains("spinning"));

type Box = { left: number; right: number; top: number; bottom: number; width: number; height: number };
// The song's lines are measured as drawn, each line of text, not as their elements' boxes, which
// span the whole column and so never overlap the buttons.
const songLayout = (page: Page) =>
  page.evaluate(
    ({ copySelector, shareSelector }) => {
      const box = (r: DOMRect): Box => ({
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      });
      const lines = (selector: string) => {
        const element = document.querySelector(`.meta ${selector}`);
        if (!element) return [];
        const range = document.createRange();
        range.selectNodeContents(element);
        return [...range.getClientRects()].map(box);
      };
      const shownBox = (selector: string) => {
        const found = document.querySelector(selector);
        return found && found.getClientRects().length > 0 ? box(found.getBoundingClientRect()) : null;
      };
      return {
        title: lines(".title"),
        artist: lines(".artist"),
        album: lines(".album"),
        textLeft: [...document.querySelectorAll(".meta .title, .meta .artist, .meta .album")].map((e) =>
          Math.round(e.getBoundingClientRect().left),
        ),
        titleWide:
          document.querySelector(".meta .title")!.getBoundingClientRect().width ===
          document.querySelector(".meta")!.clientWidth,
        copy: shownBox(copySelector),
        share: shownBox(shareSelector),
        sideways: document.documentElement.scrollWidth > innerWidth,
      };
    },
    { copySelector: COPY_LINK, shareSelector: SHARE },
  );
type Layout = Awaited<ReturnType<typeof songLayout>>;
const textBottom = (layout: Layout) =>
  Math.max(...[...layout.title, ...layout.artist, ...layout.album].map((line) => line.bottom));
const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
function layoutFaults(layout: Layout) {
  const faults = [];
  const text = [...layout.title, ...layout.artist, ...layout.album];
  const besideLines = [...layout.artist, ...layout.album];
  if (layout.copy && besideLines.length > 0) {
    const linesMiddle =
      (Math.min(...besideLines.map((l) => l.top)) + Math.max(...besideLines.map((l) => l.bottom))) / 2;
    const buttonsMiddle = (layout.copy.top + layout.copy.bottom) / 2;
    if (Math.abs(buttonsMiddle - linesMiddle) > 3)
      faults.push(`the buttons' middle is at ${buttonsMiddle}, the lines' at ${linesMiddle}`);
  }
  for (const [name, button] of [
    ["Copy", layout.copy],
    ["Share", layout.share],
  ] as const) {
    if (!button) continue;
    if (Math.round(button.width) !== 48 || Math.round(button.height) !== 48)
      faults.push(`${name} is ${button.width}×${button.height}`);
    if (text.some((line) => overlaps(line, button))) faults.push(`${name} overlaps the text`);
  }
  if (layout.copy && layout.share && layout.copy.right > layout.share.left) faults.push("Share is not right of Copy");
  if (layout.sideways) faults.push("the page scrolls sideways");
  if (new Set(layout.textLeft).size !== 1) faults.push(`the lines start at ${layout.textLeft.join(", ")}`);
  return faults;
}

for (const viewport of PHONE_AND_DESKTOP) {
  test(`at ${viewport.width} px Copy then Share sit beside the artist and the album, centred on them, left-aligned lines, the first music app moves down no further than the song's lines grew by wrapping beside them, and no other button is on the page`, async ({
    openBopPage,
  }) => {
    const song = { album: ALBUM };
    const { page, problems } = await openBopPage({ looking: false, song, viewport, beforeLoad: shareSheet });
    const layout = await songLayout(page);
    const { copy, share } = layout;
    const beside =
      copy !== null &&
      share !== null &&
      [...layout.artist, ...layout.album].every((line) => line.right <= copy.left) &&
      share.top === copy.top;
    const withScript = await firstMusicAppTop(page);
    const otherButtons = await page.locator("main button:not(.round)").count();
    const noScript = await openBopPage({ looking: false, song, viewport, script: false });
    const withoutScript = await firstMusicAppTop(noScript.page);
    const bareLayout = await songLayout(noScript.page);
    // How far a line wraps beside the buttons depends on the font: with the CI runner's DejaVu Sans the
    // album takes two lines at 390 px, with a narrower font one. Only the buttons' own height may not push the music apps.
    const linesGrew = textBottom(layout) - textBottom(bareLayout);
    const musicAppsMoved = withScript - withoutScript;
    expect(
      { beside, titleWide: layout.titleWide, faults: layoutFaults(layout), otherButtons, problems },
      JSON.stringify(layout),
    ).toEqual({ beside: true, titleWide: true, faults: [], otherButtons: 0, problems: [] });
    expect(
      Math.abs(musicAppsMoved - linesGrew),
      JSON.stringify({ musicAppsMoved, linesGrew, withScript, withoutScript }),
    ).toBeLessThanOrEqual(1);
  });
}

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
  // An error from the closed share sheet would be thrown within this.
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
      return { name: element.getAttribute("aria-label"), outline: `${style.outlineStyle} ${style.outlineWidth}` };
    });
    walk.push(focus);
    if (focus.name === "Share") break;
  }
  expect(
    walk.filter((step) => step.name),
    JSON.stringify(walk),
  ).toEqual([
    { name: "Copy link", outline: "solid 2px" },
    { name: "Share", outline: "solid 2px" },
  ]);
});

const SONGS: [string, Song][] = [
  [
    "a long title, artist and album",
    {
      title: "Never Gonna Give You Up (Extended Disco Remix by Somebody With A Very Long Name)",
      artist: "Rick Astley, The Very Long Orchestra Of Somewhere, and Friends",
      album: "Whenever You Need Somebody (Deluxe Remastered Anniversary Edition, 2022)",
    },
  ],
  ["an unbroken word for an artist", { artist: "Rickastleyrickastleyrickastleyrickastley", album: ALBUM }],
  ["no album", { album: null }],
  ["an album and no artist", { artist: "", album: ALBUM }],
  ["neither artist nor album", { artist: "", album: null }],
];
for (const [name, song] of SONGS) {
  for (const viewport of PHONE_AND_DESKTOP) {
    test(`at ${viewport.width} px a song with ${name} lays out with no overlap, the buttons centred on the artist and album, and nothing sideways`, async ({
      openBopPage,
    }) => {
      const { page } = await openBopPage({ looking: false, song, viewport, beforeLoad: shareSheet });
      const layout = await songLayout(page);
      const shown = layout.copy !== null && layout.share !== null;
      const metaHolds = await page.locator(".meta").evaluate((meta) => {
        const box = meta.getBoundingClientRect();
        return [...meta.querySelectorAll(".pass-on button")].every((b) => {
          const r = b.getBoundingClientRect();
          return r.bottom <= box.bottom && r.top >= box.top;
        });
      });
      expect({ shown, metaHolds, faults: layoutFaults(layout) }, JSON.stringify(layout)).toEqual({
        shown: true,
        metaHolds: true,
        faults: [],
      });
    });
  }
}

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

test('a click on the cover copies the short link, says "Copied" on the cover for 1.6 s, and slides the record out; a second click slides it back', async ({
  openBopPage,
  site,
}) => {
  const { page } = await openBopPage({ looking: false, permissions: CLIPBOARD_ALLOWED, beforeLoad: installClock });
  await stopClock(page);
  const before = { says: await coverSaid(page).textContent(), out: await recordIsOut(page) };
  await page.click(".cover");
  await expect(coverSaid(page)).toHaveText("Copied");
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
});

test('a copy the browser refuses says "Couldn\'t copy" on the cover and at the Copy button, then both go, with no error', async ({
  openBopPage,
}) => {
  const refuseCopies = (context: BrowserContext) =>
    context.addInitScript(() => {
      Clipboard.prototype.writeText = () => Promise.reject(new Error("refused"));
    });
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
  await page.click(COPY_LINK);
  await expect(copySaid(page)).toHaveText("Couldn't copy");
  await page.clock.runFor(1700);
  expect({ cover: await coverSaid(page).textContent(), button: await copySaid(page).textContent(), problems }).toEqual({
    cover: "",
    button: "",
    problems: [],
  });
});

test("without the clipboard API the copy still works, and leaves nothing behind in the page", async ({
  openBopPage,
  site,
}) => {
  // An old browser, or a page not served over https, has no navigator.clipboard.
  const noClipboardApi = (context: BrowserContext) =>
    context.addInitScript(() => {
      window.realClipboard = navigator.clipboard;
      Object.defineProperty(Navigator.prototype, "clipboard", { value: undefined });
    });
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
