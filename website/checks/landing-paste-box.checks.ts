import { LONGEST_PASTE } from "@boppin/paste";
import {
  NO_SONG,
  PHONE_AND_DESKTOP,
  SPOTIFY_LINK,
  expect,
  linkRows,
  paste,
  pause,
  rowsShow,
  runOn,
  shownNote,
  shownRows,
  test,
  toldNote,
  type,
} from "./pages";

const EMPTY_BOX = "Paste a song link, or search for a song.";
const ISRC = "USUG11904206";

test("pasting a link submits it at once, with no row", async ({ openLanding }) => {
  // The post stays unanswered, so the page is still the landing page when its rows are counted.
  const { page, submits } = await openLanding({ held: new Promise(() => {}) });
  await paste(page, SPOTIFY_LINK);
  await expect.poll(() => submits).toEqual([SPOTIFY_LINK]);
  expect(await page.locator(".suggest [role=option]").count()).toBe(0);
});

for (const words of ["will.i.am", "Mr.Brightside/Killers", "Nightcore://Remix"]) {
  test(`pasting ${JSON.stringify(words)} waits for Enter, which posts nothing and says no song was found`, async ({
    openLanding,
  }) => {
    const { page, submits, suggests } = await openLanding({ suggest: () => ({ rows: [], delay: 0 }) });
    await paste(page, words);
    await runOn(page, 500);
    const afterPaste = submits.length;
    await page.keyboard.press("Enter");
    await expect.poll(() => shownNote(page)).toBe(NO_SONG);
    await runOn(page, 300);
    expect({ afterPaste, submits, suggests }).toEqual({ afterPaste: 0, submits: [], suggests: [words] });
  });
}

test(`pasting a link and words of over ${LONGEST_PASTE} characters keeps them whole in the box, and posts and asks nothing`, async ({
  openLanding,
}) => {
  // Cut short the paste would make a bop, and the held post keeps the landing page to look at.
  const { page, submits, suggests } = await openLanding({ held: new Promise(() => {}) });
  const long = `${SPOTIFY_LINK} ${"a".repeat(LONGEST_PASTE)}`;
  await paste(page, long);
  await runOn(page, 500);
  expect({ box: await page.locator("#url").inputValue(), submits, suggests }).toEqual({
    box: long,
    submits: [],
    suggests: [],
  });
});

for (const [typed, says, how] of [
  [SPOTIFY_LINK, "Bop this link", "Enter"],
  [ISRC, "Bop this ISRC", "a click"],
] as const) {
  test(`typing ${JSON.stringify(typed)} shows one "${says}" row holding the text, and ${how} on it makes the bop`, async ({
    openLanding,
  }) => {
    const { page, submits, problems } = await openLanding();
    await type(page, typed);
    await pause(page);
    await expect.poll(() => linkRows(page)).toEqual([{ says, text: typed, on: true }]);
    if (how === "Enter") await page.keyboard.press("Enter");
    else await page.locator(".suggest [role=option]").first().click();
    await expect.poll(() => submits).toEqual([typed]);
    expect(problems).toEqual([]);
  });
}

test('a pasted bare host and path, which only the server can tell is a link, gets the "Bop this link" row, and Enter posts it', async ({
  openLanding,
}) => {
  const { page, submits } = await openLanding({ suggest: () => ({ rows: [], delay: 0 }) });
  await paste(page, "deezer.com/track/3135556");
  await pause(page);
  await rowsShow(page);
  const afterPaste = { submits: submits.length, rows: await linkRows(page) };
  await page.keyboard.press("Enter");
  await expect.poll(() => submits).toEqual(["deezer.com/track/3135556"]);
  expect(afterPaste).toEqual({
    submits: 0,
    rows: [{ says: "Bop this link", text: "deezer.com/track/3135556", on: true }],
  });
});

test('the "Bop this ISRC" row is an option of the combobox, named by what it says and its text: the box points at it, Escape closes it, an arrow key reaches it again, and Enter picks it', async ({
  openLanding,
}) => {
  const { page, submits } = await openLanding();
  await type(page, ISRC);
  await rowsShow(page);
  const box = page.getByRole("combobox", { name: "Song link" });
  const listbox = page.getByRole("listbox", { name: "Songs" });
  const named = await listbox.getByRole("option", { name: `Bop this ISRC ${ISRC}` }).count();
  const first = {
    expanded: await box.getAttribute("aria-expanded"),
    active: await box.getAttribute("aria-activedescendant"),
  };
  await page.keyboard.press("Escape");
  const closed = await page.locator(".suggest").isHidden();
  await page.keyboard.press("ArrowDown");
  const reached = {
    shown: await page.locator(".suggest").isVisible(),
    rows: await linkRows(page),
    active: await box.getAttribute("aria-activedescendant"),
  };
  const activeIsRow = await page.evaluate(
    (id) => document.querySelector(`[id="${id ?? ""}"]`)?.getAttribute("role") === "option",
    reached.active,
  );
  await page.keyboard.press("Enter");
  await expect.poll(() => submits).toEqual([ISRC]);
  expect({
    named,
    expanded: first.expanded,
    closed,
    shown: reached.shown,
    rows: reached.rows.map((row) => row.on),
    activeIsRow,
  }).toEqual({ named: 1, expanded: "true", closed: true, shown: true, rows: [true], activeIsRow: true });
  expect(first.active).not.toBeNull();
});

test("Enter on a box of spaces says what goes in it, and posts and asks nothing", async ({ openLanding }) => {
  const { page, submits, suggests } = await openLanding();
  await page.fill("#url", "   ");
  await page.focus("#url");
  await page.keyboard.press("Enter");
  await expect.poll(() => shownNote(page)).toBe(EMPTY_BOX);
  expect({ told: await toldNote(page), submits, suggests }).toEqual({ told: EMPTY_BOX, submits: [], suggests: [] });
});

for (const viewport of PHONE_AND_DESKTOP) {
  test(`at ${viewport.width} px the paste box has no button but the clear button`, async ({ openLanding }) => {
    const { page, problems } = await openLanding({ viewport });
    await page.fill("#url", "blinding lig");
    const buttons = await page
      .locator("form.convert button:visible")
      .evaluateAll((all: readonly HTMLElement[]) =>
        all.map((button) => button.getAttribute("aria-label") ?? button.textContent.trim()),
      );
    expect({ buttons, problems }).toEqual({ buttons: ["Clear"], problems: [] });
  });
}

test("Enter on words the browser put back on back/forward asks for their rows and shows them", async ({
  openLanding,
}) => {
  // A browser may put a field's text back with no input event, which Playwright's Chromium can't be made to do.
  const { page, suggests, submits, problems } = await openLanding();
  await page.evaluate(() => {
    document.querySelector<HTMLInputElement>("#url")!.value = "blinding lights";
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: false }));
  });
  await page.focus("#url");
  await page.keyboard.press("Enter");
  await rowsShow(page);
  expect({ suggests, shown: (await shownRows(page)).length, submits, problems }).toEqual({
    suggests: ["blinding lights"],
    shown: 5,
    submits: [],
    problems: [],
  });
});
