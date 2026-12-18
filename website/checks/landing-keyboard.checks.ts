import type { Page } from "@playwright/test";
import {
  KEYBOARD,
  PHONE_WITH_TOUCH,
  REFUSED,
  SPOTIFY_LINK,
  expect,
  lowerKeyboard,
  paste,
  raiseKeyboard,
  test,
} from "./pages";
import { PHONE_SIDEWAYS, places, settled, noteAndField } from "./first-screen";

/** Where everything is while a keyboard is up that no focused box raised, which then goes again. */
async function placesOverAKeyboard(page: Page) {
  await raiseKeyboard(page, { height: KEYBOARD.height, scrolls: 0 });
  const meanwhile = await settled(page);
  await page.evaluate(() => {
    window.keyboardStandIn.lower();
  });
  return meanwhile;
}

/** The wordmark as small as the top row has it, beside the Settings button. */
function expectWordmarkInTopRow({ wordmark, settingsButton }: Readonly<Awaited<ReturnType<typeof places>>>) {
  expect.soft(wordmark.width, "the wordmark is 110 px wide").toBeGreaterThanOrEqual(108);
  expect.soft(wordmark.width).toBeLessThanOrEqual(112);
  expect
    .soft(wordmark.top, "the wordmark is in the top row, beside the Settings button")
    .toBeLessThan(settingsButton.bottom);
  expect.soft(wordmark.bottom).toBeGreaterThan(settingsButton.top);
}

test("the keyboard up on a phone: nothing moves before the box has focus and the keyboard is reported; then the box rides whole just above it, the page scrolled back once, the wordmark in the top row and the record where it rests; and everything is back once it closes", async ({
  openLanding,
}) => {
  const { page, problems } = await openLanding({ screen: PHONE_WITH_TOUCH, keyboard: true });
  const rest = await places(page);
  await test.step("a finger on the box, and a keyboard reported while the box has no focus, move nothing", async () => {
    await page.locator("#url").dispatchEvent("pointerdown");
    expect.soft(await placesOverAKeyboard(page)).toEqual(rest);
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
    expectWordmarkInTopRow(up);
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

const PANNED = 150;
/** Where a box shows once the view is panned: that much higher than the page lays it out. */
const panned = (box: { readonly top: number; readonly bottom: number }) => ({
  top: box.top - PANNED,
  bottom: box.bottom - PANNED,
});

test("where the browser pans the view over the page for the keyboard instead of scrolling it, the page follows, so the box still rides 8 px above the keyboard, the wordmark in the top row and the record where it rests", async ({
  openLanding,
}) => {
  const { page } = await openLanding({ screen: PHONE_WITH_TOUCH, keyboard: true });
  const rest = await places(page);
  await page.focus("#url");
  await raiseKeyboard(page, { height: KEYBOARD.height, scrolls: 0, pans: PANNED });
  const drawn = await settled(page);
  expect({
    aboveKeyboard: rest.height - KEYBOARD.height - panned(drawn.field).bottom,
    record: panned(drawn.record),
    settingsButtonTop: panned(drawn.settingsButton).top,
    wordmarkInTopRow: panned(drawn.wordmark).top < panned(drawn.settingsButton).bottom,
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
