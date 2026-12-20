import type { Page, WebSocketRoute } from "@playwright/test";
import { RULES } from "../src/rules/look";
import type { BopPage } from "./open-bop-page";
import { appleState, appleTurnsReal, expect, held, installClock, runClockTo, stopClock, test } from "./pages";
import type { Site } from "./serving";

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
  // A close takes a moment of real time to reach the check.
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
  // A wrong Auto-open navigates away mid-wait, and the URL check below names that failure better.
  const turned = await appleTurnsReal(page).then(
    () => true,
    () => false,
  );
  await page.waitForTimeout(800);
  expect(page.url()).toBe(site.PAGE);
  expect(turned).toBe(true);
});

test("a short link with ?waited=1 shows the bop page and opens no music app, its Saved music app's real link stored", async ({
  openBopPage,
  site,
}) => {
  const { page, context } = await openBopPage({ cookie: "saved-music-app=deezer", query: "?waited=1" });
  await expect(page.locator("h1.title")).toHaveText("Never Gonna Give You Up");
  await page.waitForTimeout(800);
  expect({ url: page.url(), cookies: await context.cookies() }).toEqual({ url: `${site.PAGE}?waited=1`, cookies: [] });
});

test("a short link with ?waited=1 takes the Saved music app's link found later in place of its search link and opens nothing", async ({
  openBopPage,
  site,
}) => {
  const { page, live } = await openBopPage({ cookie: "saved-music-app=apple", query: "?waited=1" });
  (await live).send(site.wire.found([site.APPLE_LINK]));
  await appleTurnsReal(page);
  await page.waitForTimeout(800);
  expect({ url: page.url(), href: (await appleState(page)).href }).toEqual({
    url: `${site.PAGE}?waited=1`,
    href: site.APPLE_LINK.url,
  });
});

const setVisibility = (page: Page, state: "hidden" | "visible") =>
  page.evaluate((now) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => now });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);

async function linkWhileAway({ page, live }: BopPage, site: Site, sentAt: number): Promise<WebSocketRoute> {
  const ws = await live;
  await stopClock(page);
  await runClockTo(page, 2_000);
  await setVisibility(page, "hidden");
  await runClockTo(page, sentAt);
  ws.send(site.wire.found([site.APPLE_LINK]));
  await appleTurnsReal(page);
  return ws;
}

const BACK_IN_TIME = RULES.autoOpenWithin - 2_000;

test(`a Saved music app's link sent while the person is away is taken when they come back at ${BACK_IN_TIME / 1000} s, and they are Auto-opened`, async ({
  openBopPage,
  site,
}) => {
  const opened = await openBopPage({ cookie: "saved-music-app=apple", beforeLoad: installClock });
  const { page } = opened;
  await linkWhileAway(opened, site, 6_000);
  await page.waitForTimeout(800);
  const whileAway = page.url();
  await runClockTo(page, BACK_IN_TIME);
  await setVisibility(page, "visible");
  await expect(page).toHaveURL(site.APPLE_LINK.url);
  expect(whileAway).toBe(site.PAGE);
});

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
    const opened = await openBopPage({ cookie: "saved-music-app=apple", beforeLoad: installClock });
    const { page } = opened;
    const ws = await linkWhileAway(opened, site, 3_000);
    await runClockTo(page, 4_000);
    await end(page, ws, site.wire.done());
    // A message or a close takes a moment of real time to reach the page.
    await page.waitForTimeout(200);
    await runClockTo(page, backAt);
    await setVisibility(page, "visible");
    if (backAt < RULES.autoOpenWithin) await expect(page).toHaveURL(site.APPLE_LINK.url);
    else {
      await page.waitForTimeout(800);
      expect({ url: page.url(), href: (await appleState(page)).href }).toEqual({
        url: site.PAGE,
        href: site.APPLE_LINK.url,
      });
    }
  });
}

// A phone's browser drops the socket in the background, or still calls a dead one open.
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
  await page.waitForTimeout(500);
  expect((await appleState(page)).search).toBe(true);
});
