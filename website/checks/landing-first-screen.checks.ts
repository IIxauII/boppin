import {
  DESKTOP_WITH_A_MOUSE,
  PAGE_COLOURS,
  PHONES_PICK_SCREENS,
  PHONE_WITH_TOUCH,
  REFUSED,
  SPOTIFY_LINK,
  expect,
  lowerKeyboard,
  paste,
  raiseKeyboard,
  test,
  typeUntilSuggested,
} from "./pages";
import { places, noteAndField } from "./first-screen";

// Where the first screen puts the Paste box, the record and the wordmark, at rest and while typing,
// on the four screens the landing page picks its layout for (#305's "The first screen, state by state").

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

for (const colorScheme of ["light", "dark"] as const) {
  test(`in ${colorScheme} mode the box, the Suggestions above it and a refusal's note are drawn solid in the page's colours`, async ({
    openLanding,
  }) => {
    const { page } = await openLanding({ screen: PHONE_WITH_TOUCH, keyboard: true, colorScheme, answer: "refused" });
    const colours = (selector: string) =>
      page.evaluate((drawn) => {
        const style = getComputedStyle(document.querySelector(drawn)!);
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
