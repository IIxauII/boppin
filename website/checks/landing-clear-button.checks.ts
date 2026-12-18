import type { Locator } from "@playwright/test";
import { REFUSED, SPOTIFY_LINK, expect, held, paste, test, typeUntilSuggested, BOP_BUTTON } from "./pages";
import { COLOURS, MEASURES } from "../src/look";

const rgb = (hex: string) => `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(", ")})`;

/** The clear button as drawn, and its cross: their sizes, where the cross's middle is in the button, and its strokes. */
const cross = (clear: Locator) =>
  clear.evaluate((button) => {
    const stroke = button.querySelector("path")!;
    const style = getComputedStyle(stroke);
    const box = stroke.getBoundingClientRect();
    const around = button.getBoundingClientRect();
    return {
      button: [around.width, around.height],
      cross: [box.width, box.height],
      middle: [box.x + box.width / 2 - around.x, box.y + box.height / 2 - around.y],
      ink: style.stroke,
      stroke: style.strokeWidth,
      ends: style.strokeLinecap,
    };
  });

test("the clear button", async ({ openLanding }) => {
  const { page, problems } = await openLanding();
  const clear = page.locator("[data-clear]");
  const empty = await clear.isVisible();
  await typeUntilSuggested(page, "blinding lig");
  await test.step("the clear button shows only once the box holds text", async () => {
    expect.soft({ empty, typed: await clear.isVisible() }).toEqual({ empty: false, typed: true });
  });
  await test.step("the clear button is the look's: its size, its muted cross and the cross's strokes", async () => {
    const drawn = await cross(clear);
    const { clearButton, clearGlyph, clearGlyphInset, clearGlyphStroke } = MEASURES;
    const across = clearGlyph - 2 * clearGlyphInset;
    expect.soft(drawn).toEqual({
      button: [clearButton, clearButton],
      cross: [across, across],
      middle: [clearButton / 2, clearButton / 2],
      ink: rgb(COLOURS.light.clearGlyph),
      stroke: `${clearGlyphStroke}px`,
      ends: "round",
    });
  });
  await test.step("the clear button empties the box, takes the suggestions away and leaves the keyboard in the box, pressed with the mouse or from the keyboard", async () => {
    await clear.click();
    const cleared = await page.evaluate(() => ({
      text: document.querySelector<HTMLInputElement>("#url")!.value,
      focus: document.activeElement!.id,
      rows: document.querySelectorAll(".suggest [role=option]").length,
      panelHidden: document.querySelector<HTMLElement>(".suggest")!.hidden,
    }));
    // Pressed from the keyboard, the button itself has the focus: the script has to hand it back.
    await page.fill("#url", "bl");
    await clear.focus();
    await page.keyboard.press("Enter");
    const byKeyboard = await page.evaluate(() => ({
      text: document.querySelector<HTMLInputElement>("#url")!.value,
      focus: document.activeElement!.id,
    }));
    expect.soft({ cleared, shows: await clear.isVisible(), byKeyboard, problems }).toEqual({
      cleared: { text: "", focus: "url", rows: 0, panelHidden: true },
      shows: false,
      byKeyboard: { text: "", focus: "url" },
      problems: [],
    });
  });
});

test("the clear button drops the suggestion call that was about to go, and typing again sends one", async ({
  openLanding,
}) => {
  const { page, suggests } = await openLanding();
  await page.fill("#url", "blinding lig");
  await page.click("[data-clear]");
  await page.clock.runFor(1000);
  // Other words after the same pause do send a call, so the pause was long enough to send the first.
  await page.fill("#url", "blinding lights");
  await page.clock.runFor(1000);
  await expect.poll(() => suggests.length).toBe(1);
  // The dropped call would be counted within this.
  await page.waitForTimeout(200);
  expect(suggests).toEqual(["blinding lights"]);
});

test("without the script there is no clear button, and the bop button is never disabled", async ({ openLanding }) => {
  const { page } = await openLanding({ script: false });
  const submit = page.locator(BOP_BUTTON);
  const emptyDisabled = await submit.isDisabled();
  await page.fill("#url", "blinding lig");
  expect({
    emptyDisabled,
    disabled: await submit.isDisabled(),
    clear: await page.locator("[data-clear]").isVisible(),
  }).toEqual({ emptyDisabled: false, disabled: false, clear: false });
});

test("the clear button empties the box and closes the Suggestions, and hides during a wait", async ({
  openLanding,
}) => {
  const answer = held();
  const { page, suggests } = await openLanding({ held: answer.until, answer: "refused" });
  const clear = () => page.locator(".field .clear").isVisible();
  await typeUntilSuggested(page, "blinding lig");
  const before = await clear();
  await page.click(".field .clear");
  await page.clock.runFor(500);
  const cleared = {
    box: await page.inputValue("#url"),
    open: await page.locator(".suggest").isVisible(),
    after: await clear(),
  };
  await paste(page, SPOTIFY_LINK);
  const waiting = await clear();
  answer.release();
  await expect(page.locator("#error")).toHaveText(REFUSED);
  expect({ before, cleared, waiting, refused: await clear(), suggests }).toEqual({
    before: true,
    cleared: { box: "", open: false, after: false },
    waiting: false,
    refused: true,
    suggests: ["blinding lig"],
  });
});
