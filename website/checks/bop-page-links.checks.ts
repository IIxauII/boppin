import type { Page, WebSocketRoute } from "@playwright/test";
import { MEASURES, RULES } from "../src/look";
import {
  APPLE_BUTTON,
  appleState,
  appleTurnsReal,
  expect,
  held,
  installClock,
  runClockTo,
  stopClock,
  test,
} from "./pages";

const order = (page: Page) =>
  page.locator("a.music-app").evaluateAll((all) => all.map((a) => a.dataset.musicApp).join(" "));
const buttonStyles = (page: Page) =>
  page.locator("a.music-app").evaluateAll(
    (all) =>
      new Set(
        all.map((a) => {
          const s = getComputedStyle(a);
          return [
            s.borderTopStyle,
            s.borderTopWidth,
            s.borderTopColor,
            s.color,
            s.opacity,
            s.fontWeight,
            a.getBoundingClientRect().height,
          ].join("|");
        }),
      ).size,
  );
const boxes = (page: Page) =>
  page.locator("a.music-app").evaluateAll((all) =>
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
    new MutationObserver((records) => {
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
      new MutationObserver((_, observer) => {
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
    const halfway = await page.evaluate(() => window.heldFade);
    expect.soft(halfway.fades).toBe(2);
    for (const mark of [halfway.go, halfway.find]) {
      expect.soft(mark).toBeGreaterThan(0);
      expect.soft(mark).toBeLessThan(1);
    }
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

test('from Germany, the look finds a link for a music app behind "More apps"', async ({ openBopPage, site }) => {
  const { wire, TIDAL_LINK } = site;
  const { page, problems, live } = await openBopPage({ country: "DE" });
  const before = await order(page);
  const tidal = page.locator('a.music-app[data-music-app="tidal"]');
  const moreApps = page.locator("details.more summary");
  await test.step('from Germany five music apps show and the rest are behind a closed "More apps"', async () => {
    expect.soft(before).toBe("spotify youtube amazon apple deezer tidal soundcloud qobuz audiomack bandcamp qqmusic");
    expect.soft(await page.locator("a.music-app:visible").count()).toBe(5);
    expect.soft(await tidal.isVisible()).toBe(false);
  });
  await test.step('"More apps" says how many it holds', async () => {
    expect.soft((await moreApps.innerText()).replaceAll(/\s+/gu, " ").trim()).toBe("More apps 6");
  });

  (await live).send(wire.found([TIDAL_LINK]));
  await test.step('a real link swaps into a button behind the closed "More apps", and nothing is reordered', async () => {
    await expect.soft(tidal).toHaveAttribute("href", TIDAL_LINK.url);
    expect.soft(await tidal.isVisible()).toBe(false);
    expect.soft(await order(page)).toBe(before);
    expect.soft(problems).toEqual([]);
  });
  await moreApps.click();
  await test.step("opened, it shows the found link as a real one", async () => {
    expect.soft(await tidal.isVisible()).toBe(true);
    expect.soft(await page.getByRole("link", { name: "Open in Tidal", exact: true }).count()).toBe(1);
  });
  await test.step('the swapped row still shows TIDAL\'s diamond and the name "Tidal"', async () => {
    expect.soft(await tidal.locator("svg.ic").isVisible()).toBe(true);
    expect.soft(await tidal.locator(".name").textContent()).toBe("Open in Tidal");
  });
});

for (const [colorScheme, ink] of [
  ["light", "rgb(0, 0, 0)"],
  ["dark", "rgb(255, 255, 255)"],
] as const) {
  test(`${colorScheme}: TIDAL's row behind "More apps"`, async ({ openBopPage }) => {
    const { page } = await openBopPage({ country: "DE", looking: false, colorScheme });
    await page.locator("details.more summary").click();
    await test.step(`${colorScheme}: TIDAL's diamond is ${ink}, its name in the same font as Spotify's, on a row as tall as the others`, async () => {
      const row = await page.locator('a.music-app[data-music-app="tidal"]').evaluate((a) => {
        const spotify = document.querySelector('a.music-app[data-music-app="spotify"]')!;
        const [font, spotifyFont] = [a, spotify]
          .map((musicApp) => getComputedStyle(musicApp.querySelector(".name")!))
          .map((style) => [style.fontFamily, style.fontSize, style.fontWeight, style.color].join(" "));
        return {
          fill: getComputedStyle(a.querySelector("svg.ic path")!).fill,
          font,
          spotifyFont,
          height: a.getBoundingClientRect().height,
          spotify: spotify.getBoundingClientRect().height,
        };
      });
      expect.soft(row.fill).toBe(ink);
      expect.soft(row.font).toBe(row.spotifyFont);
      expect.soft(row.height).toBe(row.spotify);
    });
    await test.step(`${colorScheme}: a Tidal search link is named "Tidal search"`, async () => {
      expect.soft(await page.getByRole("link", { name: "Tidal search", exact: true }).count()).toBe(1);
    });
    await test.step(`${colorScheme}: "More apps" shows no TIDAL mark`, async () => {
      const stack = await page
        .locator("details.more .stack > span")
        .evaluateAll((all) => all.map((span) => span.getAttribute("class")).join(" "));
      expect.soft(stack).toBe("music-app-soundcloud music-app-qobuz music-app-audiomack music-app-bandcamp");
    });
  });
}

test('the marks in "More apps" start in line with the music apps\' marks above, each over the one before', async ({
  openBopPage,
}) => {
  const { page } = await openBopPage({ country: "DE", looking: false });
  const marks = (selector: string) =>
    page
      .locator(selector)
      .evaluateAll((all) =>
        all.map((mark) => mark.getBoundingClientRect()).map(({ left, width }) => ({ left, width })),
      );
  const [above] = await marks("a.music-app:visible .ic");
  const step = MEASURES.moreAppsMark - MEASURES.moreAppsMarkOverlap;
  expect(await marks("details.more .stack .ic")).toEqual(
    [0, 1, 2, 3].map((index) => ({
      left: above!.left + MEASURES.moreAppsStackInset + index * step,
      width: MEASURES.moreAppsMark,
    })),
  );
});

test('"More apps" without the page\'s script', async ({ openBopPage }) => {
  const { page } = await openBopPage({ country: "DE", script: false, looking: false });
  const hidden = page.locator('a.music-app[data-music-app="soundcloud"]');
  const moreApps = page.locator("details.more summary");
  const closed = !(await hidden.isVisible());
  await moreApps.click();
  await test.step('"More apps" opens with the page\'s script blocked', async () => {
    expect.soft(closed).toBe(true);
    expect.soft(await hidden.isVisible()).toBe(true);
    expect.soft(await page.locator("a.music-app:visible").count()).toBe(11);
  });
  await test.step('every button has the same border, colour, weight and height, behind "More apps" too', async () => {
    expect.soft(await buttonStyles(page)).toBe(1);
  });
  await moreApps.press("Enter");
  await test.step("and closes again from the keyboard", async () => {
    expect.soft(await hidden.isVisible()).toBe(false);
  });
});

test("the Saved music app is first, with no tag beside its name", async ({ openBopPage }) => {
  const { page } = await openBopPage({ country: "DE", cookie: "saved-music-app=tidal", looking: false });
  const first = page.locator("a.music-app").first();
  expect({
    first: await first.getAttribute("data-music-app"),
    tags: await page.locator(".music-app .tag").count(),
  }).toEqual({ first: "tidal", tags: 0 });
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

test("the page stops listening about 35 s after it loaded", async ({ openBopPage, site }) => {
  const { page, seen, live } = await openBopPage({
    beforeLoad: installClock,
    socket: (ws) => {
      ws.send(site.wire.snapshot());
    },
  });
  await live;
  await stopClock(page);
  await runClockTo(page, 34_000);
  // A close takes a moment to reach the check.
  await page.waitForTimeout(200);
  const closedAt34s = seen.closedByPage;
  await page.clock.runFor(2_000);
  await expect.poll(() => seen.closedByPage, "closed at 36 s").toBe(true);
  expect(closedAt34s, "closed at 34 s").toBe(false);
});

test("Auto-open opens the Saved music app's link that arrives within 10 s", async ({ openBopPage, site }) => {
  const { page, live } = await openBopPage({ cookie: "saved-music-app=apple", beforeLoad: installClock });
  await stopClock(page);
  await runClockTo(page, 9_500);
  (await live).send(site.wire.found([site.APPLE_LINK]));
  await expect(page).toHaveURL(site.APPLE_LINK.url);
});

test("a Saved music app's link after 10 s turns its button real and opens nothing", async ({ openBopPage, site }) => {
  const { page, live } = await openBopPage({ cookie: "saved-music-app=apple", beforeLoad: installClock });
  await stopClock(page);
  await runClockTo(page, 10_500);
  (await live).send(site.wire.found([site.APPLE_LINK]));
  // A wrong Auto-open navigates away mid-wait; the URL check below names that failure.
  const turned = await appleTurnsReal(page).then(
    () => true,
    () => false,
  );
  await page.waitForTimeout(800);
  expect(page.url()).toBe(site.PAGE);
  expect(turned).toBe(true);
});

const setVisibility = (page: Page, state: "hidden" | "visible") =>
  page.evaluate((now) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => now });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);

// ../libs/bop/cases/auto-open.json: a desktop's background tab keeps its socket, and a link sent to it shows at once, but its Auto-open waits for the person.
for (const [backAt, then] of [
  [RULES.autoOpenWithin - 2_000, "auto-open"],
  [RULES.autoOpenWithin + 2_000, "show the bop page"],
] as const) {
  test(`a Saved music app's link sent while the person is away is taken when they come back at ${backAt / 1000} s, and they ${then === "auto-open" ? "are Auto-opened" : "see the bop page"}`, async ({
    openBopPage,
    site,
  }) => {
    const { page, live } = await openBopPage({ cookie: "saved-music-app=apple", beforeLoad: installClock });
    const ws = await live;
    await stopClock(page);
    await runClockTo(page, 2_000);
    await setVisibility(page, "hidden");
    await runClockTo(page, 6_000);
    ws.send(site.wire.found([site.APPLE_LINK]));
    await appleTurnsReal(page);
    // An Auto-open while nobody looks would navigate within this.
    await page.waitForTimeout(800);
    const whileAway = page.url();
    await runClockTo(page, backAt);
    await setVisibility(page, "visible");
    if (then === "auto-open") await expect(page).toHaveURL(site.APPLE_LINK.url);
    else {
      await appleTurnsReal(page);
      await page.waitForTimeout(800);
      expect(page.url()).toBe(site.PAGE);
    }
    expect(whileAway).toBe(site.PAGE);
  });
}

// ../libs/bop/cases/live-links.json and auto-open.json: a link that reached the page before it stopped listening is kept.
const ENDINGS: [string, (page: Page, ws: WebSocketRoute, done: string) => Promise<unknown>, number][] = [
  [
    "the look's done",
    (_, ws, done) => {
      ws.send(done);
      return Promise.resolve();
    },
    RULES.autoOpenWithin - 5_000,
  ],
  ["the socket's close", (_, ws) => ws.close({ code: 1001 }), RULES.autoOpenWithin - 5_000],
  [
    `${RULES.liveLinksFor / 1000} s`,
    (page) => runClockTo(page, RULES.liveLinksFor + 1_000),
    RULES.liveLinksFor + 5_000,
  ],
];
for (const [ending, end, backAt] of ENDINGS) {
  test(`a Saved music app's link sent while the person is away is kept when ${ending} comes before they come back at ${backAt / 1000} s`, async ({
    openBopPage,
    site,
  }) => {
    const { page, live } = await openBopPage({ cookie: "saved-music-app=apple", beforeLoad: installClock });
    const ws = await live;
    await stopClock(page);
    await runClockTo(page, 2_000);
    await setVisibility(page, "hidden");
    await runClockTo(page, 3_000);
    ws.send(site.wire.found([site.APPLE_LINK]));
    await appleTurnsReal(page);
    await runClockTo(page, 4_000);
    await end(page, ws, site.wire.done());
    // A message or a close takes a moment to reach the page.
    await page.waitForTimeout(200);
    await runClockTo(page, backAt);
    await setVisibility(page, "visible");
    if (backAt < RULES.autoOpenWithin) await expect(page).toHaveURL(site.APPLE_LINK.url);
    else {
      // A wrong Auto-open would navigate within this.
      await page.waitForTimeout(800);
      expect({ url: page.url(), href: (await appleState(page)).href }).toEqual({
        url: site.PAGE,
        href: site.APPLE_LINK.url,
      });
    }
  });
}

// ../libs/bop/cases/live-links.json: a phone's browser drops the socket in the background, or still calls a dead one open.
for (const drops of [true, false]) {
  test(`coming back asks once for the links found meanwhile and listens on a new socket, the old one ${drops ? "dropped" : "still open"}`, async ({
    openBopPage,
    site,
  }) => {
    const sockets: WebSocketRoute[] = [];
    const { page, seen, live } = await openBopPage({
      country: "DE",
      links: [site.APPLE_LINK],
      socket: (ws) => {
        sockets.push(ws);
        ws.send(site.wire.snapshot());
      },
    });
    await live;
    await setVisibility(page, "hidden");
    if (drops) await sockets[0]!.close({ code: 1001 });
    await setVisibility(page, "visible");
    await appleTurnsReal(page);
    await expect.poll(() => sockets.length).toBe(2);
    sockets[1]!.send(site.wire.found([site.TIDAL_LINK]));
    await expect(page.locator('a.music-app[data-music-app="tidal"]')).toHaveAttribute("href", site.TIDAL_LINK.url);
    expect({ sockets: seen.sockets, linkFetches: seen.linkFetches }).toEqual({ sockets: 2, linkFetches: 1 });
  });
}

test("the answer to an ask that comes after the page stopped listening changes nothing", async ({
  openBopPage,
  site,
}) => {
  const answer = held();
  const { page, seen, live } = await openBopPage({
    beforeLoad: installClock,
    links: [site.APPLE_LINK],
    linksHeld: answer.until,
  });
  await live;
  await stopClock(page);
  await setVisibility(page, "hidden");
  await runClockTo(page, RULES.liveLinksFor - 100);
  await setVisibility(page, "visible");
  await expect.poll(() => seen.linkFetches).toBe(1);
  await runClockTo(page, RULES.liveLinksFor + 100);
  answer.release();
  // A wrong swap would show within this.
  await page.waitForTimeout(500);
  expect((await appleState(page)).search).toBe(true);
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
      .evaluateAll((all: HTMLAnchorElement[]) =>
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
  ];
  const refused = { musicApp: 'apple"]', url: "https://evil.example/" };
  const { page, problems, live } = await openBopPage();
  const ws = await test.step("the page opens its socket", () => live);
  await page.evaluate(
    ({ button, ids }) => {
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
      .evaluateAll((all: HTMLAnchorElement[], url) => all.filter((a) => a.href === url).length, refused.url);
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
