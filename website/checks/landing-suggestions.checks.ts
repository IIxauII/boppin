import {
  FINDING,
  SPOTIFY_LINK,
  expect,
  held,
  highlighted,
  keys,
  paste,
  pause,
  rowsShow,
  runOn,
  shownNote,
  shownRows,
  test,
  toldNote,
  type,
  typeUntilSuggested,
} from "./pages";

const KEEP_TYPING = "Keep typing: a song search needs 3 letters.";

test("typing words, then Enter", async ({ openLanding, site }) => {
  const { page, submits, suggests, problems } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  const shown = await shownRows(page);
  await test.step("typing words and pausing sends one suggestion call, for the words typed", () => {
    expect.soft(suggests).toEqual(["blinding lig"]);
  });
  await test.step("the suggestions show with The Weeknd's song first and highlighted", () => {
    expect.soft(shown.length).toBe(5);
    expect.soft(shown[0]).toEqual({ link: site.SUGGESTED_ROWS[0]!.link, on: true });
    expect.soft(shown.filter((row) => row.on).length).toBe(1);
  });
  await page.keyboard.press("Enter");
  await test.step("Enter makes the bop of the highlighted row", async () => {
    await expect.poll(() => submits).toEqual([site.SUGGESTED_ROWS[0]!.link]);
    expect.soft(problems).toEqual([]);
  });
});

test("a long press on a row still makes its bop", async ({ openLanding, site }) => {
  const { page, submits } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  const row = (await page.locator(`.suggest [data-link="${site.SUGGESTED_ROWS[1]!.link}"]`).boundingBox())!;
  await page.mouse.move(row.x + row.width / 2, row.y + row.height / 2);
  await page.mouse.down();
  // Held past the 200 ms the panel waits after the box loses focus.
  await page.clock.runFor(400);
  await page.mouse.up();
  await expect.poll(() => submits).toEqual([site.SUGGESTED_ROWS[1]!.link]);
});

test("Enter again while a picked row converts opens nothing and asks nothing", async ({ openLanding }) => {
  const { page, submits, suggests } = await openLanding({ held: new Promise(() => {}) });
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  await expect.poll(() => submits.length).toBe(1);
  await page.keyboard.press("Enter");
  await runOn(page, 500);
  expect({
    note: await shownNote(page),
    rows: (await shownRows(page)).length,
    suggests: suggests.length,
    submits: submits.length,
  }).toEqual({ note: "", rows: 0, suggests: 1, submits: 1 });
});

test("Enter before the rows show", async ({ openLanding, site }) => {
  // The page's clock stands still, so a call sent before the answer is one sent without the typing pause.
  const answer = held();
  const { page, submits, suggests, problems } = await openLanding({
    suggest: () => ({ rows: site.SUGGESTED_ROWS, delay: answer.until }),
  });
  await page.fill("#url", "blinding lig");
  await page.keyboard.press("Enter");
  await test.step('Enter before the rows asks for them at once, says "Finding songs" with a spinner, then shows them with the first highlighted, and bops nothing', async () => {
    await expect.poll(() => suggests.length).toBe(1);
    const finding = {
      note: await shownNote(page),
      told: await toldNote(page),
      spins: await page.locator(".suggest .note").evaluate((note) => getComputedStyle(note, "::after").animationName),
      rows: (await shownRows(page)).length,
      focus: await page.evaluate(() => document.activeElement!.id),
    };
    answer.release();
    await rowsShow(page);
    const shown = await shownRows(page);
    expect.soft(finding).toEqual({ note: FINDING, told: FINDING, spins: "spin", rows: 0, focus: "url" });
    expect.soft(shown.map((row) => row.on)).toEqual([true, false, false, false, false]);
    expect
      .soft({
        note: await shownNote(page),
        expanded: await page.locator("#url").getAttribute("aria-expanded"),
        suggests: suggests.length,
        submits,
        problems,
      })
      .toEqual({ note: "", expanded: "true", suggests: 1, submits: [], problems: [] });
  });
  await test.step("after Enter before the rows, Enter picks the first row", async () => {
    await page.keyboard.press("Enter");
    await expect.poll(() => submits).toEqual([site.SUGGESTED_ROWS[0]!.link]);
  });
});

test("fewer than three characters, or a pasted link, send no suggestion call", async ({ openLanding }) => {
  const { page, suggests } = await openLanding();
  await type(page, "bl");
  await runOn(page, 700);
  const short = suggests.length;
  await page.fill("#url", "");
  await paste(page, SPOTIFY_LINK);
  await runOn(page, 900);
  expect({ short, suggests }).toEqual({ short: 0, suggests: [] });
});

test("Enter after the words changed", async ({ openLanding, site }) => {
  const rows = site.SUGGESTED_ROWS;
  const answer = held();
  const { page, submits, suggests } = await openLanding({
    suggest: (words) =>
      words === "blinding light" ? { rows: rows.slice(1), delay: answer.until } : { rows, delay: 0 },
  });
  await typeUntilSuggested(page, "blinding lig");
  await keys(page, "ht");
  await page.keyboard.press("Enter");
  const finding = { note: await shownNote(page), rows: (await shownRows(page)).length };
  await page.keyboard.press("Enter");
  answer.release();
  await rowsShow(page);
  const shown = await shownRows(page);
  await test.step("Enter after the words changed, before new rows show, takes the old rows away, asks for the new words' rows and bops nothing, also when pressed again", () => {
    expect
      .soft({ finding, suggests, submits })
      .toEqual({ finding: { note: FINDING, rows: 0 }, suggests: ["blinding lig", "blinding light"], submits: [] });
    expect.soft(shown.length).toBe(4);
    expect.soft(shown[0]).toEqual({ link: rows[1]!.link, on: true });
  });
  await test.step("Enter then picks the first of the new rows", async () => {
    await page.keyboard.press("Enter");
    await expect.poll(() => submits).toEqual([rows[1]!.link]);
  });
});

test("Enter on rows closed with Escape shows them again and bops nothing", async ({ openLanding }) => {
  const { page, submits } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  expect({ rows: (await shownRows(page)).length, on: await highlighted(page), submits }).toEqual({
    rows: 5,
    on: 0,
    submits: [],
  });
});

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
    // A status region is read out when its text changes.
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

test("white space added while a song search is unanswered asks nothing more, and keeps its note and then its rows", async ({
  openLanding,
  site,
}) => {
  const answer = held();
  const { page, suggests } = await openLanding({ suggest: () => ({ rows: site.SUGGESTED_ROWS, delay: answer.until }) });
  await type(page, "blinding");
  await page.keyboard.press("Enter");
  await expect.poll(() => suggests.length).toBe(1);
  await keys(page, " ");
  await pause(page);
  await runOn(page, 500);
  const finding = await shownNote(page);
  answer.release();
  await rowsShow(page);
  expect({ finding, rows: (await shownRows(page)).length, box: await page.inputValue("#url"), suggests }).toEqual({
    finding: FINDING,
    rows: 5,
    box: "blinding ",
    suggests: ["blinding"],
  });
});

test("a newer call cancels the one still running", async ({ openLanding, site }) => {
  // The first call answers late, after the second was sent: only the second's rows may show.
  const rows = site.SUGGESTED_ROWS;
  const late = held();
  const { page, suggests } = await openLanding({
    suggest: (words) =>
      words === "blinding" ? { rows: rows.slice(0, 1), delay: late.until } : { rows: rows.slice(3), delay: 0 },
  });
  await type(page, "blinding");
  await pause(page);
  await expect.poll(() => suggests).toEqual(["blinding"]);
  await keys(page, " lig");
  await pause(page);
  await rowsShow(page);
  late.release();
  // The late answer would have changed the rows within this.
  await page.waitForTimeout(500);
  expect({ suggests, shown: (await shownRows(page)).map((row) => row.link) }).toEqual({
    suggests: ["blinding", "blinding lig"],
    shown: [rows[3]!.link, rows[4]!.link],
  });
});

test("without the script there is no combobox and no suggestion call, and Enter submits the words", async ({
  openLanding,
}) => {
  const { page, submits, suggests } = await openLanding({ script: false });
  await page.fill("#url", "blinding lig");
  // Longer than the pause that sends a call where the script runs.
  await page.waitForTimeout(700);
  const combobox = await page.getByRole("combobox").count();
  await page.keyboard.press("Enter");
  await expect.poll(() => submits).toEqual(["blinding lig"]);
  expect({ combobox, suggests }).toEqual({ combobox: 0, suggests: [] });
});
