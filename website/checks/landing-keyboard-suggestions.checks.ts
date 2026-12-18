import type { Page } from "@playwright/test";
import {
  KEYBOARD,
  PHONE_WITH_TOUCH,
  expect,
  highlighted,
  lowerKeyboard,
  raiseKeyboard,
  test,
  typeUntilSuggested,
  type Screen,
} from "./pages";
import { PHONE_SIDEWAYS, places, settled } from "./first-screen";

const SMALL_PHONE: Screen = { name: "a small phone", viewport: { width: 375, height: 667 }, touch: true };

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
        } as const;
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
    text: form.querySelector<HTMLInputElement>("#url")!.value,
    held: form.classList.contains("busy"),
    panel: form.querySelector<HTMLElement>(".suggest")!.hidden,
  }));
  expect({ field: waiting.field, box }).toEqual({
    field: rest.field,
    box: { text: "blinding lig", held: true, panel: true },
  });
});
