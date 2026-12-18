import { DESKTOP, PAGE_COLOURS, PHONE, expect, test } from "./pages";
import type { Locator, Page } from "@playwright/test";
import { STORE_LISTINGS } from "../src/contact";

const OPEN_LINKS_IN = ".open-links";
const firstRowSays = (page: Page) => page.locator(`${OPEN_LINKS_IN} summary .value`);
const choice = (page: Page, name: string) =>
  page.locator(`${OPEN_LINKS_IN} ul`).getByRole("link", { name, exact: true });
const ticked = (page: Page) => page.locator(`${OPEN_LINKS_IN} a[aria-current="true"]:has(.tick) .name`);

/** What the Settings button draws: the faders are three square caps at different heights, broken out of one stroked path. */
const drawing = (button: Locator) =>
  button.evaluate((a) => {
    const svg = a.querySelector("svg")!;
    const [iconSize, buttonSize] = [svg, a]
      .map((element) => element.getBoundingClientRect())
      .map((box) => [Math.round(box.width), Math.round(box.height)]);
    const caps = [...svg.querySelectorAll("rect")].map((cap) => cap.getBoundingClientRect());
    return {
      iconSize,
      buttonSize,
      caps: caps.length,
      capsAtDifferentHeights: new Set(caps.map((cap) => Math.round(cap.y))).size === caps.length,
      strokes: svg.querySelectorAll("path").length,
    };
  });

for (const viewport of [PHONE, DESKTOP]) {
  test(`the landing page's Settings button at ${viewport.width} × ${viewport.height} is a link named Settings that draws the faders, top right over the record, and leads to Settings`, async ({
    openSite,
  }) => {
    const { page, origin } = await openSite({ at: "/", viewport });
    const button = page.getByRole("link", { name: "Settings", exact: true });
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute("title", "Settings");
    expect(await page.locator("footer").count()).toBe(0);
    expect(await drawing(button)).toEqual({
      iconSize: [21, 21],
      buttonSize: [44, 44],
      caps: 3,
      capsAtDifferentHeights: true,
      strokes: 1,
    });

    const box = (await button.boundingBox())!;
    const inset = viewport === DESKTOP ? 24 : 16;
    expect({ right: Math.round(viewport.width - box.x - box.width), top: Math.round(box.y) }).toEqual({
      right: inset,
      top: inset,
    });
    // Nothing covers it, the record included: a tap at its middle lands on it.
    const atMiddle = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest("a")?.getAttribute("href"),
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    );
    expect(atMiddle).toBe("/settings");

    await button.click();
    await expect(page).toHaveURL(`${origin}/settings`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings");
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`in ${colorScheme} mode the faders are drawn in the page's text colour on the page's solid fill`, async ({
    openLanding,
  }) => {
    const { page } = await openLanding({ colorScheme, viewport: DESKTOP });
    const colours = await page.getByRole("link", { name: "Settings", exact: true }).evaluate((a) => ({
      background: getComputedStyle(a).backgroundColor,
      ink: getComputedStyle(a.querySelector("svg")!).color,
    }));
    // The page's own fill, so the record passing under the corner never shows through.
    expect(colours).toEqual(PAGE_COLOURS[colorScheme]);
  });
}

test("Settings shows no title: its level-one heading Settings is there for a screen reader, and the first group starts right under the ‹", async ({
  openSite,
}) => {
  const { page } = await openSite({ script: false });
  await expect(page).toHaveTitle("Settings · boppin");
  const heading = page.getByRole("heading", { level: 1, name: "Settings", exact: true });
  await expect(heading).toHaveCount(1);
  expect(
    await heading.evaluate((h) => {
      const box = h.getBoundingClientRect();
      return box.width <= 1 && box.height <= 1;
    }),
  ).toBe(true);

  const back = (await page.getByRole("link", { name: "Back", exact: true }).boundingBox())!;
  const firstGroup = (await page.locator(".settings .group").first().boundingBox())!;
  const gap = firstGroup.y - (back.y + back.height);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThanOrEqual(24);
});

test("without a script, Open links in unfolds in place, and a first Saved music app is saved there", async ({
  openSite,
}) => {
  const { page, origin, savedMusicApp } = await openSite({ script: false });
  await expect(firstRowSays(page)).toHaveText("Ask each time");
  await expect(choice(page, "Deezer")).toBeHidden();

  await test.step("the row unfolds the list under it, Ask each time first and ticked, every music app with its mark", async () => {
    const privacyBefore = (await page.getByRole("link", { name: "Privacy and terms" }).boundingBox())!.y;
    await page.locator(`${OPEN_LINKS_IN} summary`).click();
    await expect(choice(page, "Deezer")).toBeVisible();
    expect(await page.locator(`${OPEN_LINKS_IN} ul .name`).first().textContent()).toBe("Ask each time");
    await expect(ticked(page)).toHaveText(["Ask each time"]);
    expect(await page.locator(`${OPEN_LINKS_IN} ul svg.ic`).count()).toBe(11);
    // In place: it pushes the rows under it down instead of floating over them.
    expect((await page.getByRole("link", { name: "Privacy and terms" }).boundingBox())!.y).toBeGreaterThan(
      privacyBefore,
    );
  });

  await test.step("a pick saves it and comes back to Settings, folded, the first row naming it", async () => {
    await choice(page, "Deezer").click();
    await expect(page).toHaveURL(`${origin}/settings`);
    await expect(firstRowSays(page)).toHaveText("Deezer");
    await expect(choice(page, "Deezer")).toBeHidden();
    expect(await page.locator(".notice").count()).toBe(0);
    expect(await savedMusicApp()).toBe("deezer");
  });
});

test("a pick replaces the Saved music app, and the list ticks it", async ({ openSite }) => {
  const { page, origin, savedMusicApp } = await openSite({ script: false, savedMusicApp: "spotify" });
  await expect(firstRowSays(page)).toHaveText("Spotify");
  await page.locator(`${OPEN_LINKS_IN} summary`).click();
  await expect(ticked(page)).toHaveText(["Spotify"]);
  await choice(page, "Apple Music").click();
  await expect(page).toHaveURL(`${origin}/settings`);
  await expect(firstRowSays(page)).toHaveText("Apple Music");
  expect(await savedMusicApp()).toBe("apple");
  await page.locator(`${OPEN_LINKS_IN} summary`).click();
  await expect(ticked(page)).toHaveText(["Apple Music"]);
});

test("Ask each time clears the Saved music app, and the first row says Ask each time", async ({ openSite }) => {
  const { page, origin, savedMusicApp } = await openSite({ script: false, savedMusicApp: "tidal" });
  await page.locator(`${OPEN_LINKS_IN} summary`).click();
  await choice(page, "Ask each time").click();
  await expect(page).toHaveURL(`${origin}/settings`);
  await expect(firstRowSays(page)).toHaveText("Ask each time");
  expect(await savedMusicApp()).toBeNull();
});

test("the ‹ is a link named Back that leads to the landing page, also when Settings was opened by its address", async ({
  openSite,
}) => {
  const { page, origin } = await openSite({ script: false });
  const back = page.getByRole("link", { name: "Back", exact: true });
  await expect(back).toHaveAttribute("title", "Back");
  await back.click();
  await expect(page).toHaveURL(`${origin}/`);
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toBeVisible();
});

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const ANDROID_PHONE =
  "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36";
const COMPUTER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36";
const APP_STORE = "https://apps.apple.com/app/id6841894901";
const GOOGLE_PLAY = "https://play.google.com/store/apps/details?id=de.boppin";
const TWO_PUBLIC = STORE_LISTINGS.map((listing) => ({ ...listing, public: true }));

const card = (page: Page) => page.locator(".app-card");
const storeButtons = (page: Page) => card(page).locator(".stores").getByRole("link");

/** The cards' place: under Source code, one under the other, and the last things on the page. */
async function lastUnderSourceCode(page: Page): Promise<void> {
  const sourceCode = (await page.getByRole("link", { name: "Source code" }).boundingBox())!;
  const tops = await card(page).evaluateAll((sections) =>
    sections.map((section) => section.getBoundingClientRect().top),
  );
  expect(tops[0]).toBeGreaterThan(sourceCode.y + sourceCode.height);
  expect(tops.every((top, i) => i === 0 || tops[i - 1]! < top)).toBe(true);
  expect(
    await card(page)
      .last()
      .evaluate((section) => section.nextElementSibling === null && section.parentElement?.tagName === "MAIN"),
  ).toBe(true);
}

const IPHONE_CARD = { title: "boppin for iPhone", stores: ["App Store"] };
const ANDROID_CARD = { title: "boppin for Android", stores: ["Google Play"] };
const ANDROID_TEST_CARD = { title: "boppin for Android", stores: ["Test group", "Google Play (test)"] };
const READERS = [
  { reader: "an iPhone", userAgent: IPHONE, viewport: PHONE, onePublic: [IPHONE_CARD], twoPublic: [IPHONE_CARD] },
  {
    reader: "an Android phone",
    userAgent: ANDROID_PHONE,
    viewport: PHONE,
    onePublic: [ANDROID_TEST_CARD],
    twoPublic: [ANDROID_CARD],
  },
  {
    reader: "a computer",
    userAgent: COMPUTER,
    viewport: DESKTOP,
    onePublic: [IPHONE_CARD, ANDROID_TEST_CARD],
    twoPublic: [IPHONE_CARD, ANDROID_CARD],
  },
  {
    reader: "a computer in a narrow window",
    userAgent: COMPUTER,
    viewport: PHONE,
    onePublic: [IPHONE_CARD, ANDROID_TEST_CARD],
    twoPublic: [IPHONE_CARD, ANDROID_CARD],
  },
];

for (const { reader, userAgent, viewport, onePublic, twoPublic } of READERS) {
  for (const [stores, storeListings, due] of [
    ["only the App Store public, Google Play in a test", STORE_LISTINGS, onePublic],
    ["both stores public", TWO_PUBLIC, twoPublic],
  ] as const) {
    test(`as ${reader} sees it with ${stores}, Settings ends on a card for each phone, under Source code: ${due.map((c) => `${c.title} with ${c.stores.join(" and ")}`).join("; ")}`, async ({
      openSite,
    }) => {
      const { page } = await openSite({ userAgent, viewport, storeListings });
      await expect(page.locator(".settings .group").first().locator("summary")).toContainText("Open links in");
      await expect(card(page)).toHaveCount(due.length);
      await lastUnderSourceCode(page);
      for (const [i, { title, stores: names }] of due.entries()) {
        const one = card(page).nth(i);
        await expect(one).toBeVisible();
        await expect(one.getByRole("heading", { level: 2 })).toHaveText(title);
        await expect(one.locator("p")).toHaveText("Share a song straight from your music app.");
        const buttons = one.locator(".stores").getByRole("link");
        await expect(buttons).toHaveText(names);
        expect(
          await one.locator("img.icon").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
        ).toBe(true);
        const boxes = await buttons.evaluateAll((links) =>
          links
            .map((link) => link.getBoundingClientRect())
            .map(({ x, y, right }) => ({ x: Math.round(x), y: Math.round(y), right: Math.round(right) })),
        );
        const cardRight = Math.round((await one.boundingBox())!.x + (await one.boundingBox())!.width);
        // In a narrow window the reader's font decides whether the buttons share a row or stack.
        if (viewport === DESKTOP) expect(new Set(boxes.map((box) => box.y)).size).toBe(1);
        expect(
          boxes.every(
            (box, j) =>
              j === 0 || boxes[j - 1]!.y < box.y || (boxes[j - 1]!.y === box.y && boxes[j - 1]!.right < box.x),
          ),
        ).toBe(true);
        expect(boxes.every((box) => box.right <= cardRight)).toBe(true);
      }
    });
  }
}

for (const [locale, names] of [
  ["en-US", ["Test group", "Google Play (test)"]],
  ["de-DE", ["Testgruppe", "Google Play (Test)"]],
] as const) {
  test(`on an Android phone 320 wide in ${locale}, the test's buttons stack when side by side they wouldn't fit, each whole inside the card`, async ({
    openSite,
  }) => {
    const { page } = await openSite({ userAgent: ANDROID_PHONE, viewport: { width: 320, height: 640 }, locale });
    const buttons = storeButtons(page);
    await expect(buttons).toHaveText([...names]);
    const box = (await card(page).boundingBox())!;
    const fits = await buttons.evaluateAll((links) =>
      links.map((link) => ({
        whole: link.scrollWidth <= link.clientWidth,
        height: link.getBoundingClientRect().height,
        left: link.getBoundingClientRect().left,
        right: link.getBoundingClientRect().right,
      })),
    );
    expect(
      fits.every(
        ({ whole, height, left, right }) => whole && height <= 50 && left >= box.x && right <= box.x + box.width,
      ),
    ).toBe(true);
  });
}

for (const [store, address] of [
  ["App Store", APP_STORE],
  ["Google Play", GOOGLE_PLAY],
] as const) {
  test(`without a script, the ${store} button is a link named ${store} that leaves to its listing`, async ({
    openSite,
  }) => {
    const { page } = await openSite({
      script: false,
      userAgent: COMPUTER,
      viewport: DESKTOP,
      storeListings: TWO_PUBLIC,
    });
    const button = storeButtons(page).getByText(store, { exact: true });
    await expect(page.getByRole("link", { name: store, exact: true })).toHaveAttribute("href", address);
    await expect(button.locator("svg.leaves")).toHaveCount(1);
    await button.click();
    await expect(page).toHaveURL(address);
  });
}

for (const [button, address] of [
  ["Test group", "https://groups.google.com/g/bopping-test"],
  ["Google Play (test)", "https://play.google.com/apps/testing/de.boppin"],
] as const) {
  test(`without a script, on an Android phone, the ${button} button is a link named ${button} that leaves to ${address}`, async ({
    openSite,
  }) => {
    const { page } = await openSite({ script: false, userAgent: ANDROID_PHONE, viewport: PHONE });
    const link = page.getByRole("link", { name: button, exact: true });
    await expect(link).toHaveAttribute("href", address);
    await expect(link.locator("svg.leaves")).toHaveCount(1);
    await link.click();
    await expect(page).toHaveURL(address);
  });
}

test("the German page names the phone in German, keeps the stores' names, and sends the App Store button to Apple's German page", async ({
  openSite,
}) => {
  const { page } = await openSite({
    userAgent: COMPUTER,
    viewport: DESKTOP,
    storeListings: TWO_PUBLIC,
    locale: "de-DE",
  });
  await expect(card(page).getByRole("heading", { level: 2 })).toHaveText(["boppin für iPhone", "boppin für Android"]);
  await expect(card(page).locator("p")).toHaveText([
    "Teile einen Song direkt aus deiner Musik-App.",
    "Teile einen Song direkt aus deiner Musik-App.",
  ]);
  await expect(storeButtons(page)).toHaveText(["App Store", "Google Play"]);
  await expect(storeButtons(page).first()).toHaveAttribute("href", "https://apps.apple.com/de/app/id6841894901");
});

test("unfolding Open links in pushes the card down", async ({ openSite }) => {
  const { page } = await openSite({ userAgent: IPHONE });
  const before = (await card(page).boundingBox())!.y;
  await page.locator(`${OPEN_LINKS_IN} summary`).click();
  await expect(choice(page, "Deezer")).toBeVisible();
  expect((await card(page).boundingBox())!.y).toBeGreaterThan(before);
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const viewport of [PHONE, DESKTOP]) {
    for (const [stores, storeListings] of [
      ["both stores public", TWO_PUBLIC],
      ["Google Play in a test", STORE_LISTINGS],
    ] as const) {
      test(`in ${colorScheme} mode at ${viewport.width} × ${viewport.height}, with ${stores}, the card's buttons are the page's filled button, in its ink on its fill`, async ({
        openSite,
      }) => {
        const { page } = await openSite({ userAgent: COMPUTER, viewport, storeListings, colorScheme });
        const colours = await storeButtons(page).evaluateAll((links) =>
          links.map((link) => ({
            background: getComputedStyle(link).backgroundColor,
            ink: getComputedStyle(link).color,
          })),
        );
        const filled = { background: PAGE_COLOURS[colorScheme].ink, ink: PAGE_COLOURS[colorScheme].background };
        expect(colours).toEqual(colours.map(() => filled));
        expect(colours.length).toBeGreaterThan(1);
        const fits = await storeButtons(page).evaluateAll((links) =>
          links.every((link) => link.scrollWidth <= link.clientWidth && link.getBoundingClientRect().height <= 50),
        );
        expect(fits).toBe(true);
      });
    }
  }
}
