import type { Page } from "@playwright/test";
import { IN_THE_SAVED_MUSIC_APP, openMusicAppPage, SONG, THE_COVER, type MusicAppPage } from "./open-music-app-page";
import { expect, held, PAGE_COLOURS, PHONE, test } from "./pages";

const markup = ({ page }: MusicAppPage) => page.evaluate(() => document.documentElement.outerHTML);
const runTo = async ({ page, asked }: MusicAppPage, ms: number) =>
  page.clock.runFor(asked[0]!.openedAt + ms - (await page.evaluate(() => Date.now())));
const never = () => new Promise<never>(() => {});
const close = (page: Page) => page.getByRole("button", { name: "Close" });

const atEveryEdge = (page: Page) =>
  page.evaluate(({ width, height }) => {
    const across = [1, width / 2, width - 1];
    const down = [1, height / 2, height - 1];
    return across.flatMap((x) =>
      down.map((y) => document.elementFromPoint(x, y)?.getAttribute("popover") ?? "the page"),
    );
  }, PHONE);

const shownAtFirst = (page: Page) => page.evaluate(() => window.shownAtFirst);

async function isWholeAndUsable(page: Page) {
  await expect(page.locator(THE_COVER)).toHaveCount(0);
  await page.evaluate(() => void (window.heard = []));
  await page.locator("#play").tap();
  await page.mouse.move(100, 400);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.heard)).toEqual(expect.arrayContaining(["touchstart", "click", "wheel"]));
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`a song's page is covered whole by boppin's record, in ${colorScheme} mode, turning at the wait's speed`, async ({
    newContext,
  }) => {
    const { page } = await openMusicAppPage(newContext, { answers: never, colorScheme });
    await expect(close(page)).toBeVisible();
    expect(new Set(await atEveryEdge(page))).toEqual(new Set(["manual"]));
    const drawn = await page.locator(THE_COVER).evaluate((host) => {
      const root = host.shadowRoot!;
      const platter = root.querySelector(".platter")!;
      const { width, height, x, y } = root.querySelector(".disc")!.getBoundingClientRect();
      return {
        background: getComputedStyle(host).backgroundColor,
        opacity: getComputedStyle(host).opacity,
        strips: [...root.querySelectorAll(".strip")].map((strip) => getComputedStyle(strip).backgroundColor),
        turn: platter.getAnimations().map((animation) => animation.effect?.getComputedTiming().duration),
        middle: [Math.round(x + width / 2), Math.round(y + height / 2)],
        round: width === height && width > 200,
      };
    });
    const { background } = PAGE_COLOURS[colorScheme];
    expect(drawn).toEqual({
      background,
      opacity: "1",
      strips: [background, background],
      turn: [2400],
      middle: [PHONE.width / 2, PHONE.height / 2],
      round: true,
    });
  });
}

test("the record keeps still for a person who asked for less motion", async ({ newContext }) => {
  const { page } = await openMusicAppPage(newContext, { answers: never, reducedMotion: "reduce" });
  await expect(close(page)).toBeVisible();
  const moving = page.locator(THE_COVER).evaluate((host) => host.shadowRoot!.getAnimations().length);
  expect(await moving).toBe(0);
});

test("the native part is asked once, with the page's address and when it opened, and the tab goes on to the song", async ({
  newContext,
}) => {
  const before = Date.now();
  const { page, asked } = await openMusicAppPage(newContext, {
    answers: ({ address }) => Promise.resolve({ goTo: address === SONG ? IN_THE_SAVED_MUSIC_APP : "" }),
  });
  await expect(page).toHaveURL(IN_THE_SAVED_MUSIC_APP);
  const [first] = asked;
  expect(first).toEqual({ address: SONG, openedAt: expect.any(Number) });
  expect(first!.openedAt).toBeGreaterThanOrEqual(before);
  expect(asked.filter(({ address }) => address === SONG)).toHaveLength(1);
});

test("stepping aside leaves the page as if boppin weren't there", async ({ newContext }) => {
  const { page, asked } = await openMusicAppPage(newContext);
  await expect.poll(() => asked).toHaveLength(1);
  await expect(page.locator(THE_COVER)).toHaveCount(0);
  expect(await markup({ page, asked })).toBe(await markup(await openMusicAppPage(newContext, { extension: false })));
  await isWholeAndUsable(page);
});

test("nothing done to the cover reaches the page or scrolls it, and ✕ shows the page and drops a late answer", async ({
  newContext,
}) => {
  const answer = held();
  const { page } = await openMusicAppPage(newContext, {
    answers: () => answer.until.then(() => ({ goTo: IN_THE_SAVED_MUSIC_APP })),
  });
  await expect(close(page)).toBeVisible();
  await page.touchscreen.tap(100, 400);
  await page.mouse.move(100, 400);
  await page.mouse.wheel(0, 300);
  for (const key of ["Space", "PageDown", "Tab", "Tab"]) await page.keyboard.press(key);
  expect(await page.locator(THE_COVER).evaluate((host) => host.shadowRoot!.activeElement?.ariaLabel)).toBe("Close");
  await close(page).tap();
  expect(await page.evaluate(() => ({ heard: window.heard, scrollY }))).toEqual({ heard: [], scrollY: 0 });
  await isWholeAndUsable(page);
  answer.release();
  await page.waitForTimeout(200);
  expect(page.url()).toBe(SONG);
});

for (const key of ["Escape", "Enter"]) {
  test(`${key} closes the cover from a keyboard`, async ({ newContext }) => {
    const { page } = await openMusicAppPage(newContext, { answers: never });
    await expect(close(page)).toBeVisible();
    if (key === "Enter") await page.keyboard.press("Tab");
    await page.keyboard.press(key);
    await isWholeAndUsable(page);
  });
}

test("sound the page starts under the cover is stopped, and none once the cover is gone", async ({ newContext }) => {
  const { page } = await openMusicAppPage(newContext, { answers: never });
  const playing = () =>
    page.evaluate(() => {
      const audio = document.querySelector("audio")!;
      let stopped = 0;
      audio.pause = () => void (stopped += 1);
      audio.dispatchEvent(new Event("play"));
      audio.muted = true;
      audio.dispatchEvent(new Event("play"));
      audio.muted = false;
      return stopped;
    });
  await expect(close(page)).toBeVisible();
  expect(await playing()).toBe(1);
  await close(page).tap();
  expect(await playing()).toBe(0);
});

test("at 10 s the cover goes and an answer that comes later is dropped", async ({ newContext }) => {
  const answer = held();
  const { page, asked } = await openMusicAppPage(newContext, {
    stopped: true,
    answers: () => answer.until.then(() => ({ goTo: IN_THE_SAVED_MUSIC_APP })),
  });
  await runTo({ page, asked }, 9990);
  await expect(close(page)).toBeVisible();
  await runTo({ page, asked }, 10_000);
  await isWholeAndUsable(page);
  answer.release();
  await page.waitForTimeout(200);
  expect(page.url()).toBe(SONG);
});

test("the cover stays while the music app comes up, and goes once the tab is behind it", async ({ newContext }) => {
  const answer = held();
  const { page, asked } = await openMusicAppPage(newContext, {
    stopped: true,
    // A tab whose link an app took stays where it is.
    answers: () => answer.until.then(() => ({ goTo: "#taken-by-an-app" })),
  });
  await runTo({ page, asked }, 9000);
  answer.release();
  await expect.poll(() => page.url()).toContain("#taken-by-an-app");
  await runTo({ page, asked }, 10_500);
  await expect(close(page)).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await isWholeAndUsable(page);
});

test("a page whose tab is behind sends nobody on", async ({ newContext }) => {
  const answer = held();
  const { page } = await openMusicAppPage(newContext, {
    answers: () => answer.until.then(() => ({ goTo: IN_THE_SAVED_MUSIC_APP })),
  });
  await expect(close(page)).toBeVisible();
  await page.evaluate(() => void Object.defineProperty(document, "hidden", { value: true }));
  answer.release();
  await expect(page.locator(THE_COVER)).toHaveCount(0);
  expect(page.url()).toBe(SONG);
});

test("a native part that fails is asked once more, then the page shows", async ({ newContext }) => {
  const { page, asked } = await openMusicAppPage(newContext, { answers: () => Promise.reject(new Error("gone")) });
  await expect.poll(() => asked).toHaveLength(2);
  await isWholeAndUsable(page);
  expect(asked).toHaveLength(2);
});

test("a dialog the page opens over the cover takes the cover away, as ✕ is out of reach", async ({ newContext }) => {
  const { page } = await openMusicAppPage(newContext, { answers: never });
  await expect(close(page)).toBeVisible();
  await page.evaluate(() => {
    const dialog = document.createElement("dialog");
    document.body.append(dialog);
    dialog.showModal();
  });
  await expect(page.locator(THE_COVER)).toHaveCount(0);
  await page.evaluate(() => {
    document.querySelector("dialog")!.close();
  });
  await isWholeAndUsable(page);
});

for (const [how, at, referer] of [
  ["tapped on boppin.de's Bop page", SONG, "https://boppin.de/"],
  ["tapped on any other website", SONG, "https://example.com/"],
  ["picked in the boppin app and opened by no music app", `${SONG}#boppin`, undefined],
] as const) {
  test(`a song's page ${how} is left alone`, async ({ newContext }) => {
    const { page, asked } = await openMusicAppPage(newContext, {
      at: "https://www.deezer.com/artist/27",
      answers: never,
    });
    await page.goto(at, referer === undefined ? {} : { referer });
    await isWholeAndUsable(page);
    expect(asked).toEqual([]);
  });
}

for (const address of [
  "https://open.spotify.com/album/4LH4d3cOWNNsVw41Gqt2kv",
  "https://music.apple.com/de/playlist/x/pl.504a9420747e43ec93e4faa999a8bef9",
  "https://www.deezer.com/artist/27",
]) {
  test(`${address} is never covered`, async ({ newContext }) => {
    const { page, asked } = await openMusicAppPage(newContext, { at: address, answers: never });
    await isWholeAndUsable(page);
    expect(asked).toEqual([]);
  });
}

test("a song's page reloaded, come back to, or reached from the music app's own page is left alone", async ({
  newContext,
}) => {
  const { page, asked } = await openMusicAppPage(newContext);
  await expect.poll(() => asked).toHaveLength(1);
  await page.reload();
  await isWholeAndUsable(page);
  await page.evaluate(() => {
    scrollTo(0, 0);
  });
  await page.getByRole("link", { name: "Another song" }).click();
  await expect(page).toHaveURL(/2WfaOiMkCvy7F5fcp2zZ8L/u);
  await isWholeAndUsable(page);
  await page.goBack();
  await isWholeAndUsable(page);
  expect(asked).toHaveLength(1);
});

test("switched off in the boppin app, no song's page is covered or looked up", async ({ newContext }) => {
  const { page, asked } = await openMusicAppPage(newContext, {
    answers: never,
    catches: { kept: false, now: false },
  });
  await isWholeAndUsable(page);
  expect(asked).toHaveLength(0);
});

test("the page stays blank until the extension knows whether to cover it, and shows if it never does", async ({
  newContext,
}) => {
  const covered = await openMusicAppPage(newContext, { answers: never });
  await expect(close(covered.page)).toBeVisible();
  expect(await shownAtFirst(covered.page)).toBe(false);

  const { page } = await openMusicAppPage(newContext, { answers: never, catches: "never read" });
  expect(await shownAtFirst(page)).toBe(false);
  await isWholeAndUsable(page);
});

test("switched on again, the next song's page is caught, also where the first question fails", async ({
  newContext,
}) => {
  const { page } = await openMusicAppPage(newContext, {
    answers: ({ address }) => Promise.resolve({ goTo: address === SONG ? IN_THE_SAVED_MUSIC_APP : "" }),
    catches: { kept: false, now: true },
  });
  await expect(page).toHaveURL(IN_THE_SAVED_MUSIC_APP);
});
