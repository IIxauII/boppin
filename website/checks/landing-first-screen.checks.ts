import type { Page } from "@playwright/test";
import type { Screen } from "./pages";
import {
  DESKTOP_WITH_A_MOUSE,
  KEYBOARD,
  PAGE_COLOURS,
  PHONES_PICK_SCREENS,
  PHONE_WITH_TOUCH,
  REFUSED,
  SPOTIFY_LINK,
  expect,
  highlighted,
  lowerKeyboard,
  paste,
  raiseKeyboard,
  test,
  typeUntilSuggested,
} from "./pages";

// Where the first screen puts the Paste box, the record and the wordmark, at rest and while typing,
// on the four screens the landing page picks its layout for (#305's "The first screen, state by state").

const SMALL_PHONE: Screen = { name: "a small phone", viewport: { width: 375, height: 667 }, touch: true };
const PHONE_SIDEWAYS: Screen = { name: "a phone held sideways", viewport: { width: 844, height: 390 }, touch: true };

/** Where each part of the first screen is drawn, down the window, and what has the focus. */
const places = (page: Page) =>
  page.evaluate(() => {
    const box = (selector: string) => {
      const r = document.querySelector(selector)!.getBoundingClientRect();
      return {
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        right: Math.round(r.right),
        width: Math.round(r.width),
      };
    };
    return {
      field: box(".field"),
      record: box(".deck"),
      wordmark: box(".hero .wordmark"),
      settingsButton: box(".settings-button"),
      height: innerHeight,
      scrolled: Math.round(scrollY),
      focused: document.activeElement === document.getElementById("url"),
    };
  });

for (const screen of PHONES_PICK_SCREENS) {
  test(`at rest on ${screen.name} the box is on the page's bottom line across the record's lower edge, with the wordmark and the Settings button above it, and no focus`, async ({
    openLanding,
  }) => {
    const { page, problems } = await openLanding({ screen });
    const at = await places(page);
    expect
      .soft({ fromBottom: at.height - at.field.bottom, focused: at.focused, scrolled: at.scrolled, problems })
      .toEqual({ fromBottom: 12, focused: false, scrolled: 0, problems: [] });
    expect.soft(at.record.bottom, "the record's lower edge crosses the box").toBeGreaterThan(at.field.top);
    expect.soft(at.record.bottom).toBeLessThan(at.field.bottom);
    expect.soft(at.wordmark.bottom, "the wordmark is above the record").toBeLessThan(at.record.top);
    expect.soft(at.settingsButton.bottom).toBeLessThan(at.wordmark.top + 20);
    expect.soft(at.field.width, "the box is in the 600 px column").toBeLessThanOrEqual(560);
  });
}

test(`at rest on ${DESKTOP_WITH_A_MOUSE.name} the box is in the middle of the window, focused`, async ({
  openLanding,
}) => {
  const { page } = await openLanding({ screen: DESKTOP_WITH_A_MOUSE });
  const at = await places(page);
  const middle = (at.field.top + at.field.bottom) / 2;
  expect({ focused: at.focused, inTheMiddle: Math.abs(middle - at.height / 2) < at.height / 6 }).toEqual({
    focused: true,
    inTheMiddle: true,
  });
});

/** Once the box and the wordmark have finished moving, which their transitions do in real time. */
async function settled(page: Page) {
  let last = "";
  await expect(async () => {
    const before = last;
    last = JSON.stringify(await places(page));
    expect(last).toBe(before);
  }).toPass({ intervals: [100, 350] });
  return places(page);
}

test("the keyboard up on a phone: nothing moves before the box has focus and the keyboard is reported; then the box rides whole just above it, the page scrolled back once, the wordmark in the top row and the record where it rests; and everything is back once it closes", async ({
  openLanding,
}) => {
  const { page, problems } = await openLanding({ screen: PHONE_WITH_TOUCH, keyboard: true });
  const rest = await places(page);
  await test.step("a finger on the box, and a keyboard reported while the box has no focus, move nothing", async () => {
    await page.locator("#url").dispatchEvent("pointerdown");
    await raiseKeyboard(page, { height: KEYBOARD.height, scrolls: 0 });
    const meanwhile = await settled(page);
    await page.evaluate(() => {
      window.keyboardStandIn.lower();
    });
    expect.soft(meanwhile).toEqual(rest);
  });
  await page.evaluate(() => (window.scrolledByPage = 0));
  await page.focus("#url");
  const focused = await settled(page);
  await test.step("focus alone moves nothing", () => {
    expect.soft(focused).toEqual({ ...rest, focused: true });
  });
  await raiseKeyboard(page);
  const up = await settled(page);
  await test.step("with the keyboard up", async () => {
    expect
      .soft({
        aboveKeyboard: rest.height - KEYBOARD.height - up.field.bottom,
        fieldHeight: up.field.bottom - up.field.top,
        scrolled: up.scrolled,
        scrolledBack: await page.evaluate(() => window.scrolledByPage),
        record: up.record,
      })
      .toEqual({
        aboveKeyboard: 8,
        fieldHeight: rest.field.bottom - rest.field.top,
        scrolled: 0,
        scrolledBack: 1,
        record: rest.record,
      });
    expect.soft(up.wordmark.width, "the wordmark is 110 px wide").toBeGreaterThanOrEqual(108);
    expect.soft(up.wordmark.width).toBeLessThanOrEqual(112);
    expect
      .soft(up.wordmark.top, "the wordmark is in the top row, beside the Settings button")
      .toBeLessThan(up.settingsButton.bottom);
    expect.soft(up.wordmark.bottom).toBeGreaterThan(up.settingsButton.top);
  });
  await test.step("typing scrolls nothing more", async () => {
    await page.keyboard.type("blind");
    expect.soft(await page.evaluate(() => window.scrolledByPage)).toBe(1);
  });
  await lowerKeyboard(page);
  const after = await settled(page);
  await test.step("once it closes, everything is back where it rested", () => {
    expect.soft(after).toEqual(rest);
    expect(problems).toEqual([]);
  });
});

test("where the browser pans the view over the page for the keyboard instead of scrolling it, the page follows, so the box still rides 8 px above the keyboard, the wordmark in the top row and the record where it rests", async ({
  openLanding,
}) => {
  const { page } = await openLanding({ screen: PHONE_WITH_TOUCH, keyboard: true });
  const rest = await places(page);
  await page.focus("#url");
  await raiseKeyboard(page, { height: KEYBOARD.height, scrolls: 0, pans: 150 });
  const drawn = await settled(page);
  // What shows is drawn 150 px higher than the page lays it out.
  const shows = (box: { top: number; bottom: number }) => ({ top: box.top - 150, bottom: box.bottom - 150 });
  expect({
    aboveKeyboard: rest.height - KEYBOARD.height - shows(drawn.field).bottom,
    record: shows(drawn.record),
    settingsButtonTop: shows(drawn.settingsButton).top,
    wordmarkInTopRow: shows(drawn.wordmark).top < shows(drawn.settingsButton).bottom,
    scrolledBack: await page.evaluate(() => window.scrolledByPage),
  }).toEqual({
    aboveKeyboard: 8,
    record: { top: rest.record.top, bottom: rest.record.bottom },
    settingsButtonTop: rest.settingsButton.top,
    wordmarkInTopRow: true,
    scrolledBack: 0,
  });
});

test("a phone turned sideways with the keyboard up rests its box low in the new window, and rides the next keyboard again", async ({
  openLanding,
}) => {
  const { page } = await openLanding({ screen: PHONE_WITH_TOUCH, keyboard: true });
  await page.focus("#url");
  await raiseKeyboard(page);
  await settled(page);
  await page.setViewportSize(PHONE_SIDEWAYS.viewport);
  const turned = await settled(page);
  await lowerKeyboard(page);
  await page.focus("#url");
  await raiseKeyboard(page, { height: 200, scrolls: 0 });
  const up = await settled(page);
  expect({
    turned: PHONE_SIDEWAYS.viewport.height - turned.field.bottom,
    up: PHONE_SIDEWAYS.viewport.height - 200 - up.field.bottom,
  }).toEqual({ turned: 12, up: 8 });
});

test("a keyboard reported while the view is zoomed in moves nothing", async ({ openLanding }) => {
  const { page } = await openLanding({ screen: PHONE_WITH_TOUCH, keyboard: true });
  const rest = await places(page);
  await page.focus("#url");
  await page.evaluate(() => {
    window.keyboardStandIn.zoom(2);
  });
  await raiseKeyboard(page, { height: KEYBOARD.height, scrolls: 0 });
  expect(await settled(page)).toEqual({ ...rest, focused: true });
});

/** Each shown row's place, in the order a screen reader reads them, and the panel's. */
const suggestionPlaces = (page: Page) =>
  page.evaluate(() => {
    const panel = document.querySelector(".suggest:not([hidden])")!;
    const r = panel.getBoundingClientRect();
    return {
      panel: {
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        scrolls: panel.scrollHeight > panel.clientHeight + 1,
      },
      rows: Array.from(panel.querySelectorAll("[role=option]")).map((row) => {
        const b = row.getBoundingClientRect();
        return {
          top: Math.round(b.top),
          bottom: Math.round(b.bottom),
          on: row.getAttribute("aria-selected") === "true",
          inView: b.top >= r.top - 1 && b.bottom <= r.bottom + 1,
        };
      }),
    };
  });

test("with the keyboard up on a phone, the Suggestions open above the box, the best match next to it and first in reading order, and the arrow keys follow the screen", async ({
  openLanding,
  site,
}) => {
  const { page, submits } = await openLanding({ screen: PHONE_WITH_TOUCH, keyboard: true });
  await page.focus("#url");
  await raiseKeyboard(page);
  await typeUntilSuggested(page, "blinding lig");
  const up = await settled(page);
  const shown = await suggestionPlaces(page);
  await test.step("all five show, drawn upward from the box, the best match highlighted next to it", () => {
    const tops = shown.rows.map((row) => row.top);
    expect
      .soft({
        count: shown.rows.length,
        allInView: shown.rows.every((row) => row.inView),
        drawnUpward: tops.every((top, i) => i === 0 || top < tops[i - 1]!),
        gap: up.field.top - shown.panel.bottom,
        on: shown.rows.map((row) => row.on),
      })
      .toEqual({
        count: 5,
        allInView: true,
        drawnUpward: true,
        gap: 8,
        on: [true, false, false, false, false],
      });
    expect
      .soft(shown.rows[0]!.bottom, "the best match is the row next to the box")
      .toBeGreaterThan(shown.rows[4]!.bottom);
  });
  await test.step("Up arrow goes up the list from the best match and wraps, Down comes back, and the box keeps the keyboard", async () => {
    const walk = [];
    for (const key of ["ArrowUp", "ArrowUp", "ArrowUp", "ArrowUp", "ArrowUp", "ArrowDown"]) {
      await page.keyboard.press(key);
      walk.push(await highlighted(page));
    }
    expect.soft({ walk, focused: (await places(page)).focused }).toEqual({ walk: [1, 2, 3, 4, 0, 4], focused: true });
  });
  await test.step("closed with Escape, Up arrow opens them again on the best match", async () => {
    await page.keyboard.press("Escape");
    await page.keyboard.press("ArrowUp");
    expect.soft(await highlighted(page)).toBe(0);
  });
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect.poll(() => submits).toEqual([site.SUGGESTED_ROWS[1]!.link]);
});

test("where five don't fit, on a small phone with the keyboard up, the box stays whole and the Suggestions scroll between the top row and the box, and the arrow keys bring each into sight", async ({
  openLanding,
}) => {
  const { page } = await openLanding({ screen: SMALL_PHONE, keyboard: true });
  await page.focus("#url");
  await raiseKeyboard(page);
  await typeUntilSuggested(page, "blinding lig");
  const up = await settled(page);
  const shown = await suggestionPlaces(page);
  expect
    .soft({
      aboveKeyboard: SMALL_PHONE.viewport.height - KEYBOARD.height - up.field.bottom,
      fieldHeight: up.field.bottom - up.field.top,
      scrolls: shown.panel.scrolls,
      gap: up.field.top - shown.panel.bottom,
      bestInView: shown.rows[0]!.inView,
    })
    .toEqual({
      aboveKeyboard: 8,
      fieldHeight: 64,
      scrolls: true,
      gap: 8,
      bestInView: true,
    });
  expect
    .soft(shown.panel.top, "the Suggestions stop under the top row")
    .toBeGreaterThanOrEqual(up.settingsButton.bottom);
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowUp");
  const last = await suggestionPlaces(page);
  expect
    .soft({
      on: last.rows.map((row) => row.on),
      lastInView: last.rows[4]!.inView,
      scrolled: await page.evaluate(() => Math.round(scrollY)),
    })
    .toEqual({ on: [false, false, false, false, true], lastInView: true, scrolled: 0 });
});

test("a phone held sideways hides the top row while the keyboard is up, and the box and a Suggestion still fit above the keyboard", async ({
  openLanding,
}) => {
  const { page } = await openLanding({ screen: PHONE_SIDEWAYS, keyboard: true });
  const shows = () =>
    page.evaluate(() => ({
      settingsButton: document.querySelector(".settings-button")!.checkVisibility({ visibilityProperty: true }),
      wordmark: document.querySelector(".hero .wordmark")!.checkVisibility({ visibilityProperty: true }),
    }));
  const rest = await shows();
  await page.focus("#url");
  await raiseKeyboard(page, { height: 200, scrolls: 100 });
  await typeUntilSuggested(page, "blinding lig");
  const up = await settled(page);
  const shown = await suggestionPlaces(page);
  const typing = await shows();
  await lowerKeyboard(page);
  await settled(page);
  expect({
    rest,
    typing,
    closed: await shows(),
    aboveKeyboard: 390 - 200 - up.field.bottom,
    bestInView: shown.rows[0]!.inView,
    panelTop: shown.panel.top >= 0,
  }).toEqual({
    rest: { settingsButton: true, wordmark: true },
    typing: { settingsButton: false, wordmark: false },
    closed: { settingsButton: true, wordmark: true },
    aboveKeyboard: 8,
    bestInView: true,
    panelTop: true,
  });
});

test("a pick with the keyboard up starts a wait: the Suggestions fold away and the box rides back to its rest, holding the typed words greyed", async ({
  openLanding,
}) => {
  const { page } = await openLanding({ screen: PHONE_WITH_TOUCH, keyboard: true, held: new Promise(() => {}) });
  const rest = await places(page);
  await page.focus("#url");
  await raiseKeyboard(page);
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  // The keyboard goes with the box's focus.
  await page.evaluate(() => {
    window.keyboardStandIn.lower();
  });
  const waiting = await settled(page);
  const box = await page.locator("form.convert").evaluate((form: HTMLFormElement) => ({
    text: (form.elements.namedItem("url") as HTMLInputElement).value,
    held: form.classList.contains("busy"),
    panel: form.querySelector<HTMLElement>(".suggest")!.hidden,
  }));
  expect({ field: waiting.field, box }).toEqual({
    field: rest.field,
    box: { text: "blinding lig", held: true, panel: true },
  });
});

const noteAndField = (page: Page) =>
  page.evaluate(() => {
    const rect = (element: Element) => {
      const r = element.getBoundingClientRect();
      return {
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        width: Math.round(r.width),
      };
    };
    return {
      note: rect(document.getElementById("error")!.closest(".error")!),
      field: rect(document.querySelector(".field")!),
      box: (document.getElementById("url") as HTMLInputElement).value,
    };
  });

test("on a phone a refusal's note sits just above the box at the box's width, and rides up with it when a tap brings the keyboard", async ({
  openLanding,
}) => {
  const { page } = await openLanding({ screen: PHONE_WITH_TOUCH, keyboard: true, answer: "refused" });
  await paste(page, SPOTIFY_LINK);
  await expect(page.locator("#error")).toHaveText(REFUSED);
  await settled(page);
  const refused = await noteAndField(page);
  await page.focus("#url");
  await raiseKeyboard(page);
  await settled(page);
  const up = await noteAndField(page);
  for (const [when, at] of [
    ["at rest", refused],
    ["with the keyboard up", up],
  ] as const) {
    expect
      .soft({ gap: at.field.top - at.note.bottom, left: at.note.left, width: at.note.width, box: at.box }, when)
      .toEqual({ gap: 8, left: at.field.left, width: at.field.width, box: SPOTIFY_LINK });
  }
  expect
    .soft({
      restBottom: PHONE_WITH_TOUCH.viewport.height - refused.field.bottom,
      upBottom: PHONE_WITH_TOUCH.viewport.height - KEYBOARD.height - up.field.bottom,
    })
    .toEqual({ restBottom: 12, upBottom: 8 });
});

test(`on ${DESKTOP_WITH_A_MOUSE.name} a refusal's note stays under the box`, async ({ openLanding }) => {
  const { page } = await openLanding({ screen: DESKTOP_WITH_A_MOUSE, answer: "refused" });
  await paste(page, SPOTIFY_LINK);
  await expect(page.locator("#error")).toHaveText(REFUSED);
  const at = await noteAndField(page);
  expect({ under: at.note.top > at.field.bottom, left: at.note.left, width: at.note.width }).toEqual({
    under: true,
    left: at.field.left,
    width: at.field.width,
  });
});

test("with Reduce Motion the box and the wordmark move at once with the keyboard, and nothing animates", async ({
  openLanding,
}) => {
  const { page } = await openLanding({ screen: PHONE_WITH_TOUCH, keyboard: true, reducedMotion: "reduce" });
  const moving = () =>
    page.evaluate(
      () =>
        [document.querySelector("form.convert")!, document.querySelector(".hero")!].flatMap((element) =>
          element.getAnimations({ subtree: true }),
        ).length,
    );
  await page.focus("#url");
  const rest = await moving();
  await raiseKeyboard(page);
  const up = {
    animations: await moving(),
    aboveKeyboard: PHONE_WITH_TOUCH.viewport.height - KEYBOARD.height - (await places(page)).field.bottom,
    wordmark: (await places(page)).wordmark.width,
  };
  await lowerKeyboard(page);
  const closed = {
    animations: await moving(),
    fromBottom: PHONE_WITH_TOUCH.viewport.height - (await places(page)).field.bottom,
  };
  expect({ rest, up, closed }).toEqual({
    rest: 0,
    up: { animations: 0, aboveKeyboard: 8, wordmark: 110 },
    closed: { animations: 0, fromBottom: 12 },
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`in ${colorScheme} mode the box, the Suggestions above it and a refusal's note are drawn solid in the page's colours`, async ({
    openLanding,
  }) => {
    const { page } = await openLanding({ screen: PHONE_WITH_TOUCH, keyboard: true, colorScheme, answer: "refused" });
    const colours = (selector: string) =>
      page.evaluate((selector) => {
        const style = getComputedStyle(document.querySelector(selector)!);
        return { background: style.backgroundColor, ink: style.color };
      }, selector);
    const pageColours = await colours("body");
    await page.focus("#url");
    await raiseKeyboard(page);
    await typeUntilSuggested(page, "blinding lig");
    const panel = await colours(".suggest");
    const box = await colours("#url");
    await lowerKeyboard(page);
    await paste(page, SPOTIFY_LINK);
    await expect(page.locator("#error")).toBeVisible();
    const note = await colours(".error");
    const { background, ink } = PAGE_COLOURS[colorScheme];
    expect({ page: pageColours, panel, box: box.ink, note }).toEqual({
      page: { background, ink },
      panel: { background, ink },
      box: ink,
      note: { background, ink },
    });
  });
}
