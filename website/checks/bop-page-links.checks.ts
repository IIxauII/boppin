import type { Page, WebSocketRoute } from "@playwright/test";
import { APPLE_BUTTON, appleState, appleTurnsReal, expect, test } from "./pages";

const boxes = (page: Page) =>
  page.locator("a.music-app").evaluateAll((all: readonly HTMLElement[]) =>
    all.map((a) => {
      const r = a.getBoundingClientRect();
      return [r.x, r.y, r.width, r.height].map((edge) => Math.round(edge)).join(",");
    }),
  );
/** Records every change to the page outside Apple's button, from now on. */
const watchOutsideApple = (page: Page) =>
  page.evaluate(async (button) => {
    // The record's script draws its dust once more in the page's first frame, which is not a change to record.
    await new Promise((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(resolve);
      });
    });
    window.changedOutsideApple = [];
    new MutationObserver((records: readonly MutationRecord[]) => {
      for (const record of records) {
        const element = record.target instanceof Element ? record.target : record.target.parentElement;
        if (!element?.closest(button))
          window.changedOutsideApple.push(`${record.type} on ${element?.tagName}.${element?.className}`);
      }
    }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  }, APPLE_BUTTON);

// The arrow and the magnifier fade for 300 ms of real time, which a look from here can miss on a busy
// runner. So the page itself holds both fades halfway, in the task that turns Apple's button real,
// and `window.heldFade` gives how many it held and what the two marks show then.
const holdAppleFadeHalfway = (page: Page) =>
  page.evaluate((button) => {
    window.heldFade = new Promise((resolve) => {
      const apple = document.querySelector(button)!;
      new MutationObserver((_: readonly MutationRecord[], observer) => {
        if (apple.classList.contains("is-search")) return;
        observer.disconnect();
        window.fades = apple
          .getAnimations({ subtree: true })
          .filter((fade) => fade instanceof CSSTransition && fade.transitionProperty === "opacity");
        for (const fade of window.fades) {
          fade.pause();
          fade.currentTime = Number(fade.effect!.getComputedTiming().duration) / 2;
        }
        const opacity = (mark: string) => Number(getComputedStyle(apple.querySelector(mark)!).opacity);
        resolve({ fades: window.fades.length, go: opacity(".go"), find: opacity(".find") });
      }).observe(apple, { attributes: true, attributeFilter: ["class"] });
    });
  }, APPLE_BUTTON);
const letAppleFadeEnd = (page: Page) =>
  page.evaluate(async (button) => {
    for (const fade of window.fades) fade.play();
    await Promise.all(
      document
        .querySelector(button)!
        .getAnimations({ subtree: true })
        .map((animation) => animation.finished),
    );
  }, APPLE_BUTTON);

async function expectBothMarksHalfway(page: Page) {
  const halfway = await page.evaluate(() => window.heldFade);
  expect.soft(halfway.fades).toBe(2);
  for (const mark of [halfway.go, halfway.find]) {
    expect.soft(mark).toBeGreaterThan(0);
    expect.soft(mark).toBeLessThan(1);
  }
}

test("the look finds Apple Music's link while the page is open", async ({ openBopPage, site }) => {
  const { wire, APPLE_LINK } = site;
  const { page, problems, seen, live } = await openBopPage({
    socket: (ws) => {
      ws.send(wire.snapshot());
    },
  });
  const ws = await live;
  await watchOutsideApple(page);
  await holdAppleFadeHalfway(page);
  const before = await boxes(page);
  await test.step("a search link shows the magnifier, not the arrow", async () => {
    expect.soft(await appleState(page)).toMatchObject({ search: true, find: 1, go: 0 });
  });
  await test.step('a search link is named "Apple Music search"', async () => {
    expect.soft(await page.getByRole("link", { name: "Apple Music search", exact: true }).count()).toBe(1);
  });
  await test.step('a real link is named "Open in Deezer"', async () => {
    expect.soft(await page.getByRole("link", { name: "Open in Deezer", exact: true }).count()).toBe(1);
  });

  ws.send(wire.found([APPLE_LINK]));
  await appleTurnsReal(page);
  await test.step("the magnifier cross-fades into the arrow", async () => {
    await expectBothMarksHalfway(page);
  });
  await letAppleFadeEnd(page);
  await test.step("the button turns real in place, with its href", async () => {
    expect.soft(await appleState(page)).toEqual({ search: false, href: APPLE_LINK.url, go: 1, find: 0 });
  });
  await test.step('the found link is named "Open in Apple Music"', async () => {
    expect.soft(await page.getByRole("link", { name: "Open in Apple Music", exact: true }).count()).toBe(1);
  });
  await test.step("no button moves or resizes", async () => {
    expect.soft(await boxes(page)).toEqual(before);
  });
  await test.step("nothing outside Apple's button changes: no text, no sign of the look", async () => {
    expect.soft(await page.evaluate(() => window.changedOutsideApple)).toEqual([]);
  });

  ws.send(wire.done());
  await test.step("on done the page closes its socket", async () => {
    await expect.poll(() => seen.closedByPage).toBe(true);
  });
  await test.step("one socket, no fetch, no errors", () => {
    expect
      .soft({ sockets: seen.sockets, linkFetches: seen.linkFetches, problems })
      .toEqual({ sockets: 1, linkFetches: 0, problems: [] });
  });
});

test("with reduced motion it changes without the fade", async ({ openBopPage, site }) => {
  const { page, live } = await openBopPage({ reducedMotion: "reduce" });
  await holdAppleFadeHalfway(page);
  (await live).send(site.wire.found([site.APPLE_LINK]));
  await appleTurnsReal(page);
  expect(await page.evaluate(() => window.heldFade)).toEqual({ fades: 0, go: 1, find: 0 });
  expect(await page.locator(`${APPLE_BUTTON} .go`).evaluate((svg) => getComputedStyle(svg).transitionDuration)).toMatch(
    /^0s/u,
  );
});

test("a link already in the snapshot turns its button real", async ({ openBopPage, site }) => {
  const { page } = await openBopPage({
    socket: (ws) => {
      ws.send(site.wire.snapshot([site.APPLE_LINK]));
    },
  });
  await appleTurnsReal(page);
  expect((await appleState(page)).href).toBe(site.APPLE_LINK.url);
});

const BROKEN_SOCKETS: [string, ((ws: WebSocketRoute) => void) | null][] = [
  ["a socket that drops", (ws) => void ws.close({ code: 1001 })],
  ["a socket that can't open", null],
];

for (const [name, socket] of BROKEN_SOCKETS) {
  test(`${name} leaves the page as it is, with no error`, async ({ openBopPage, site }) => {
    const { page, problems } = await openBopPage({ socket });
    await watchOutsideApple(page);
    await page.waitForTimeout(800);
    const state = await appleState(page);
    const changed = await page.evaluate(() => window.changedOutsideApple);
    // Chromium logs the failed handshake itself; anything else is the page's.
    const pageErrors = problems.filter((text) => !text.startsWith(`WebSocket connection to '${site.LIVE}' failed`));
    expect({ search: state.search, changed, pageErrors }).toEqual({ search: true, changed: [], pageErrors: [] });
  });
}

test("a found link swaps in for every Catalog music app with a link host", async ({ openBopPage, site }) => {
  const { wire, EVERY_MUSIC_APP_FOUND } = site;
  const { page, problems } = await openBopPage({
    everyMusicAppASearch: true,
    socket: (ws) => {
      ws.send(wire.found(EVERY_MUSIC_APP_FOUND));
    },
  });
  expect(EVERY_MUSIC_APP_FOUND.length).toBeGreaterThan(0);
  const hrefs = () =>
    page
      .locator("a.music-app")
      .evaluateAll((all: readonly HTMLAnchorElement[]) =>
        Object.fromEntries(
          all.map((a) => [a.dataset.musicApp!, a.classList.contains("is-search") ? "still a search link" : a.href]),
        ),
      );
  await expect
    .poll(hrefs)
    .toMatchObject(Object.fromEntries(EVERY_MUSIC_APP_FOUND.map((link) => [link.musicApp, link.url])));
  expect(problems).toEqual([]);
});

test("links found under music app ids the Catalog doesn't have", async ({ openBopPage }) => {
  // No Catalog music app has such an id yet, so these buttons are copies of Apple's under another id.
  const found = [
    { musicApp: "qq-music", url: "https://y.qq.com/n/ryqq/songDetail/0039MnYb0qxYhV" },
    { musicApp: "music163", url: "https://music.163.com/song?id=5221167" },
  ] as const;
  const refused = { musicApp: 'apple"]', url: "https://evil.example/" };
  const { page, problems, live } = await openBopPage();
  const ws = await test.step("the page opens its socket", () => live);
  await page.evaluate(
    ({ button, ids }: { readonly button: string; readonly ids: readonly string[] }) => {
      const apple = document.querySelector<HTMLElement>(button)!;
      for (const id of ids) {
        const copy = document.importNode(apple, true);
        copy.dataset.musicApp = id;
        apple.after(copy);
      }
    },
    { button: APPLE_BUTTON, ids: found.map((link) => link.musicApp) },
  );
  // The refused link goes first, so once the others have swapped in the page has had it.
  ws.send(JSON.stringify({ type: "link", links: [refused, ...found] }));
  for (const link of found) {
    await test.step(`a found link swaps in for the music app id ${link.musicApp}`, async () => {
      await expect
        .soft(page.locator(`a.music-app[data-music-app="${link.musicApp}"]:not(.is-search)`))
        .toHaveAttribute("href", link.url);
    });
  }
  await test.step("a link under an id the check refuses changes nothing, with no error", async () => {
    const taken = await page
      .locator("a.music-app")
      .evaluateAll((all: readonly HTMLAnchorElement[], url) => all.filter((a) => a.href === url).length, refused.url);
    expect
      .soft({ search: (await appleState(page)).search, taken, problems })
      .toEqual({ search: true, taken: 0, problems: [] });
  });
});

test("with no look running the page opens no socket", async ({ openBopPage }) => {
  const { page, seen } = await openBopPage({ looking: false });
  // A socket would be counted within this.
  await page.waitForTimeout(800);
  expect(seen.sockets).toBe(0);
  expect(await page.evaluate(() => "live" in document.body.dataset)).toBe(false);
});
