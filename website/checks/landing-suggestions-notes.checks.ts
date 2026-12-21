import {
  SPOTIFY_LINK,
  expect,
  paste,
  pause,
  rowsShow,
  runOn,
  shownNote,
  shownRows,
  test,
  toldNote,
  type,
  NO_SONG,
  NOT_ANSWERING,
} from "./pages";

const KEEP_TYPING = "Keep typing: a song search needs 3 letters.";

const NO_OPTION = { options: 0, expanded: "false", active: null };

test("words that fit no song say so in the panel while typing and after Enter, read out and not an option; leaving the box keeps the note, and coming back shows it", async ({
  openLanding,
}) => {
  const { page, submits, suggests } = await openLanding({ suggest: () => ({ rows: [], delay: 0 }) });
  await type(page, "qwxzv plmkj");
  await pause(page);
  await expect.poll(() => shownNote(page)).toBe(NO_SONG);
  const told = await toldNote(page);
  const listbox = {
    options: await page.getByRole("option").count(),
    expanded: await page.locator("#url").getAttribute("aria-expanded"),
    active: await page.locator("#url").getAttribute("aria-activedescendant"),
  };
  await page.keyboard.press("Enter");
  await runOn(page, 300);
  const entered = await shownNote(page);
  await page.evaluate(() => {
    document.querySelector<HTMLElement>("#url")!.blur();
  });
  await page.clock.runFor(200);
  const blurred = await shownNote(page);
  await page.focus("#url");
  const refocused = await shownNote(page);
  expect({
    told,
    listbox,
    entered,
    blurred,
    refocused,
    suggests: suggests.length,
    submits,
    errors: await page.locator(".error").count(),
  }).toEqual({
    told: NO_SONG,
    listbox: NO_OPTION,
    entered: NO_SONG,
    blurred: NO_SONG,
    refocused: NO_SONG,
    suggests: 1,
    submits: [],
    errors: 0,
  });
});

for (const [refusal, note, why] of [
  ["visitor limit", "Hold your horses. Try again in a minute, or paste a link.", "past the visitor limit"],
  [
    "song search down",
    "Song search isn't working right now. Try again in a minute, or paste a link.",
    "while Deezer isn't answering",
  ],
  ["unreadable", NOT_ANSWERING, "while the answer can't be read"],
] as const) {
  test(`${why} the panel says "${note}" while typing and after Enter, read out, with no option to highlight or pick; it stays while typing on, and new words that get rows show the rows`, async ({
    openLanding,
    site,
  }) => {
    let refused = true;
    const { page, submits, suggests, problems } = await openLanding({
      suggest: () => ({ rows: refused ? refusal : site.SUGGESTED_ROWS, delay: 0 }),
    });
    await type(page, "blinding lig");
    await pause(page);
    await expect.poll(() => shownNote(page)).toBe(note);
    const told = await toldNote(page);
    const listbox = {
      options: await page.getByRole("option").count(),
      expanded: await page.locator("#url").getAttribute("aria-expanded"),
      active: await page.locator("#url").getAttribute("aria-activedescendant"),
    };
    await page.keyboard.press("Enter");
    await expect.poll(() => suggests.length).toBe(2);
    await expect.poll(() => shownNote(page)).toBe(note);
    const toldAfterEnter = await toldNote(page);
    await type(page, "h");
    const typingOn = await shownNote(page);
    await pause(page);
    await expect.poll(() => suggests.length).toBe(3);
    refused = false;
    await type(page, "t");
    await pause(page);
    await rowsShow(page);
    const shown = await shownRows(page);
    expect({
      told,
      listbox,
      toldAfterEnter,
      typingOn,
      shown: shown.map((row) => row.on),
      after: await shownNote(page),
      submits,
      problems,
    }).toEqual({
      told: note,
      listbox: NO_OPTION,
      toldAfterEnter: note,
      typingOn: note,
      shown: [true, false, false, false, false],
      after: "",
      submits: [],
      problems: [],
    });
  });

  test(`${why} a pasted link still bops while the note shows`, async ({ openLanding }) => {
    const { page, submits } = await openLanding({ suggest: () => ({ rows: refusal, delay: 0 }) });
    await type(page, "blinding lig");
    await pause(page);
    await expect.poll(() => shownNote(page)).toBe(note);
    await page.keyboard.press("ControlOrMeta+A");
    await paste(page, SPOTIFY_LINK);
    await expect.poll(() => submits).toEqual([SPOTIFY_LINK]);
  });
}

for (const typed of ["b", "bl"]) {
  test(`Enter on ${JSON.stringify(typed)} says a song search needs 3 letters, again on a second Enter, asks nothing and posts nothing, and typing on takes the note away`, async ({
    openLanding,
  }) => {
    const { page, submits, suggests } = await openLanding();
    await type(page, typed);
    await page.keyboard.press("Enter");
    await runOn(page, 500);
    const note = {
      shown: await shownNote(page),
      told: await toldNote(page),
      options: await page.locator(".suggest [role=option]").count(),
      expanded: await page.locator("#url").getAttribute("aria-expanded"),
    };
    await page.keyboard.press("Enter");
    // A status region is read out only when its text changes, so the second telling has to differ.
    const toldAgain = await toldNote(page);
    const asked = suggests.length;
    await page.keyboard.type("i");
    const afterTyping = { shown: await shownNote(page), told: await toldNote(page) };
    expect({ note, afterTyping, asked, submits }).toEqual({
      note: { shown: KEEP_TYPING, told: KEEP_TYPING, options: 0, expanded: "false" },
      afterTyping: { shown: "", told: "" },
      asked: 0,
      submits: [],
    });
    expect(toldAgain).not.toBe(KEEP_TYPING);
    expect(toldAgain?.trim()).toBe(KEEP_TYPING);
  });
}
