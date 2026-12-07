import { BOP_BUTTON, FINDING, NO_SONG, PHONE_AND_DESKTOP, RECORD_SETTLES, REFUSED, SPOTIFY_LINK, expect, held, keys, linkRows, paste, pause, rowsShow, runOn, shownNote, shownRows, test, toldNote, turning, type, typeUntilSuggested } from "./pages";

const EMPTY_BOX = "Paste a song link, or search for a song.";
const BARE_LINK = "deezer.com/track/908604612";
const ISRC = "USUG11904206";

for (const link of [
  "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  "Listen on Spotify: https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  "spotify:track:4uLU6hMCjMI75M1A2tKUQC",
  "GBARL0600786",
]) {
  test(`pasting the link ${JSON.stringify(link)} submits it at once, with no row`, async ({ openLanding }) => {
    // The post stays unanswered, so the page is still the landing page when its rows are counted.
    const { page, submits } = await openLanding({ held: new Promise(() => {}) });
    await paste(page, link);
    await expect.poll(() => submits).toEqual([link]);
    expect(await page.locator(".suggest [role=option]").count()).toBe(0);
  });
}

// Words are never posted: with no Suggestions for them, Enter says so. A bare host and path on a
// host boppin doesn't know is words too (#142), and so is a "://" that is no http(s) link.
for (const words of ["Bohemian Rhapsody Queen", "will.i.am", "Mr.Brightside/Killers", "Nightcore://Remix"]) {
  test(`pasting ${JSON.stringify(words)} waits for Enter, which posts nothing and says no song was found`, async ({ openLanding }) => {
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

// A link that didn't come by paste, and a bare host and path the server calls a link, get one row
// of their own, picked like a Suggestion.
for (const [typed, says] of [
  [BARE_LINK, "Bop this link"],
  [ISRC, "Bop this ISRC"],
  [SPOTIFY_LINK, "Bop this link"],
  ["isrc: usug1-19-04206", "Bop this ISRC"],
] as const) {
  for (const how of ["Enter", "a click"]) {
    test(`typing ${JSON.stringify(typed)} shows one "${says}" row holding the text, and ${how} on it makes the bop`, async ({ openLanding }) => {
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
}

test('a pasted bare host and path, which only the server can tell is a link, gets the "Bop this link" row, and Enter posts it', async ({ openLanding }) => {
  const { page, submits } = await openLanding({ suggest: () => ({ rows: [], delay: 0 }) });
  await paste(page, "deezer.com/track/3135556");
  await pause(page);
  await rowsShow(page);
  const afterPaste = { submits: submits.length, rows: await linkRows(page) };
  await page.keyboard.press("Enter");
  await expect.poll(() => submits).toEqual(["deezer.com/track/3135556"]);
  expect(afterPaste).toEqual({ submits: 0, rows: [{ says: "Bop this link", text: "deezer.com/track/3135556", on: true }] });
});

test("Enter on a typed bare host and path before the server says it is a link asks it, shows its row and bops nothing, and Enter again posts it", async ({ openLanding }) => {
  // The page's clock stands still: Enter comes before the typing pause, so the server hasn't said yet.
  const answer = held();
  const { page, submits, suggests } = await openLanding({ suggest: () => ({ rows: [], delay: answer.until }) });
  await page.fill("#url", "deezer.com/track/3135556");
  await page.keyboard.press("Enter");
  await expect.poll(() => suggests).toEqual(["deezer.com/track/3135556"]);
  const finding = await shownNote(page);
  answer.release();
  await rowsShow(page);
  const rows = await linkRows(page);
  const before = submits.length;
  await page.keyboard.press("Enter");
  await expect.poll(() => submits).toEqual(["deezer.com/track/3135556"]);
  expect({ suggests, finding, rows, before }).toEqual({ suggests: ["deezer.com/track/3135556"], finding: FINDING, rows: [{ says: "Bop this link", text: "deezer.com/track/3135556", on: true }], before: 0 });
});

test('a pasted link boppin refused, edited afterwards, gets the "Bop this link" row', async ({ openLanding }) => {
  const { page, submits } = await openLanding({ answer: "refused" });
  await paste(page, SPOTIFY_LINK);
  await expect(page.locator("#error")).toBeVisible();
  await page.focus("#url");
  await page.keyboard.press("End");
  await page.keyboard.press("Backspace");
  expect({ rows: await linkRows(page), submits }).toEqual({ rows: [{ says: "Bop this link", text: SPOTIFY_LINK.slice(0, -1), on: true }], submits: [SPOTIFY_LINK] });
});

test('the "Bop this ISRC" row is an option of the combobox, named by what it says and its text: the box points at it, Escape closes it, an arrow key reaches it again, and Enter picks it', async ({ openLanding }) => {
  const { page, submits } = await openLanding();
  await type(page, ISRC);
  await rowsShow(page);
  const box = page.getByRole("combobox", { name: "Song link" });
  const listbox = page.getByRole("listbox", { name: "Songs" });
  const named = await listbox.getByRole("option", { name: `Bop this ISRC ${ISRC}` }).count();
  const first = { expanded: await box.getAttribute("aria-expanded"), active: await box.getAttribute("aria-activedescendant") };
  await page.keyboard.press("Escape");
  const closed = await page.locator(".suggest").isHidden();
  await page.keyboard.press("ArrowDown");
  const reached = { shown: await page.locator(".suggest").isVisible(), rows: await linkRows(page), active: await box.getAttribute("aria-activedescendant") };
  const activeIsRow = await page.evaluate((id) => document.getElementById(id ?? "")?.getAttribute("role") === "option", reached.active);
  await page.keyboard.press("Enter");
  await expect.poll(() => submits).toEqual([ISRC]);
  expect({ named, expanded: first.expanded, closed, shown: reached.shown, rows: reached.rows.map((row) => row.on), activeIsRow }).toEqual({ named: 1, expanded: "true", closed: true, shown: true, rows: [true], activeIsRow: true });
  expect(first.active).not.toBeNull();
});

test("a typed link boppin refuses gets its message under the box, with the text still in it", async ({ openLanding }) => {
  const { page, submits } = await openLanding({ answer: "refused" });
  await type(page, BARE_LINK);
  await pause(page);
  await rowsShow(page);
  await page.keyboard.press("Enter");
  await expect(page.locator("#error")).toBeVisible();
  const after = { error: await page.locator("#error").textContent(), text: await page.locator("#url").inputValue(), busy: await page.locator("form.convert").evaluate((form) => form.classList.contains("busy")) };
  expect({ after, submits }).toEqual({ after: { error: REFUSED, text: BARE_LINK, busy: false }, submits: [BARE_LINK] });
});

for (const typed of ["", "   "]) {
  test(`Enter on ${typed === "" ? "an empty box" : "a box of spaces"} says what goes in it, and posts and asks nothing`, async ({ openLanding }) => {
    const { page, submits, suggests } = await openLanding();
    await page.fill("#url", typed);
    await page.focus("#url");
    await page.keyboard.press("Enter");
    await expect.poll(() => shownNote(page)).toBe(EMPTY_BOX);
    expect({ told: await toldNote(page), submits, suggests }).toEqual({ told: EMPTY_BOX, submits: [], suggests: [] });
  });
}

test("without the script Enter submits the paste box", async ({ openLanding }) => {
  const { page, submits } = await openLanding({ script: false });
  await page.fill("#url", "Bohemian Rhapsody Queen");
  await page.keyboard.press("Enter");
  await expect.poll(() => submits).toEqual(["Bohemian Rhapsody Queen"]);
});

for (const viewport of PHONE_AND_DESKTOP) {
  test(`at ${viewport.width} px the paste box has no bop button with the script, only the clear button`, async ({ openLanding }) => {
    const { page, problems } = await openLanding({ viewport });
    await page.fill("#url", "blinding lig");
    const buttons = await page.locator("form.convert button:visible").evaluateAll((all) => all.map((button) => button.getAttribute("aria-label") ?? button.textContent!.trim()));
    expect({ buttons, bopButtons: await page.locator(BOP_BUTTON).count(), problems }).toEqual({ buttons: ["Clear"], bopButtons: 0, problems: [] });
  });
}

for (const viewport of PHONE_AND_DESKTOP) {
  test(`at ${viewport.width} px without the script the bop button shows and submits a link`, async ({ openLanding }) => {
    const { page, submits } = await openLanding({ script: false, viewport });
    const shown = await page.locator(BOP_BUTTON).isVisible();
    await page.fill("#url", SPOTIFY_LINK);
    await page.click(BOP_BUTTON);
    await expect.poll(() => submits).toEqual([SPOTIFY_LINK]);
    expect(shown).toBe(true);
  });
}

test("typing removes an old error line", async ({ openLanding }) => {
  const { page } = await openLanding({ failed: "qwxzv" });
  const before = await page.locator("#error").count();
  await page.focus("#url");
  await page.keyboard.press("End");
  await page.keyboard.type(" p");
  expect({ before, after: await page.locator("#error").count(), describedBy: await page.locator("#url").getAttribute("aria-describedby") }).toEqual({ before: 1, after: 0, describedBy: null });
});

test("the clear button", async ({ openLanding }) => {
  const { page, problems } = await openLanding();
  const clear = page.locator("[data-clear]");
  const empty = await clear.isVisible();
  await typeUntilSuggested(page, "blinding lig");
  await test.step("the clear button shows only once the box holds text", async () => {
    expect.soft({ empty, typed: await clear.isVisible() }).toEqual({ empty: false, typed: true });
  });
  await test.step("the clear button empties the box, takes the suggestions away and leaves the keyboard in the box, pressed with the mouse or from the keyboard", async () => {
    await clear.click();
    const cleared = await page.evaluate(() => ({ text: (document.getElementById("url") as HTMLInputElement).value, focus: document.activeElement!.id, rows: document.querySelectorAll(".suggest [role=option]").length, panelHidden: document.querySelector<HTMLElement>(".suggest")!.hidden }));
    // Pressed from the keyboard, the button itself has the focus: the script has to hand it back.
    await page.fill("#url", "bl");
    await clear.focus();
    await page.keyboard.press("Enter");
    const byKeyboard = await page.evaluate(() => ({ text: (document.getElementById("url") as HTMLInputElement).value, focus: document.activeElement!.id }));
    expect.soft({ cleared, shows: await clear.isVisible(), byKeyboard, problems }).toEqual({ cleared: { text: "", focus: "url", rows: 0, panelHidden: true }, shows: false, byKeyboard: { text: "", focus: "url" }, problems: [] });
  });
});

test("the clear button drops the suggestion call that was about to go, and typing again sends one", async ({ openLanding }) => {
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
  expect({ emptyDisabled, disabled: await submit.isDisabled(), clear: await page.locator("[data-clear]").isVisible() }).toEqual({ emptyDisabled: false, disabled: false, clear: false });
});

test("while a paste converts", async ({ openLanding }) => {
  const answer = held();
  const { page, submits, problems } = await openLanding({ held: answer.until, answer: "refused" });
  const box = () => page.locator("form.convert").evaluate((form) => ({ busy: form.classList.contains("busy"), buttons: Array.from(form.querySelectorAll("button")).filter((button) => button.offsetParent !== null).map((button) => button.getAttribute("aria-label") ?? button.textContent!.trim()), told: form.querySelector(".bopping[role=status]")?.textContent ?? null, panelHidden: form.querySelector<HTMLElement>(".suggest")!.hidden }));
  const rpm = () => turning(page, ".deck .platter");
  const idle = await rpm();
  await paste(page, SPOTIFY_LINK);
  await expect(page.locator("form.convert .bopping:visible")).toHaveText("bopping");
  const during = await box();
  await keys(page, " x");
  await page.keyboard.press("Enter");
  const enteredMeanwhile = await box();
  await runOn(page, RECORD_SETTLES);
  const fast = await rpm();
  await test.step('while a paste converts the box says "bopping" as text where the bop button was, read out, and typing or Enter meanwhile shows no row and posts nothing more', async () => {
    const busy = { busy: true, buttons: ["Clear"], told: "bopping", panelHidden: true };
    expect.soft({ during, enteredMeanwhile, submits }).toEqual({ during: busy, enteredMeanwhile: busy, submits: [SPOTIFY_LINK] });
  });
  answer.release();
  await expect.poll(async () => (await box()).busy).toBe(false);
  await page.clock.runFor(RECORD_SETTLES);
  await test.step("the landing page's record turns at 2 rpm, at 16 rpm while a paste converts, and at 2 rpm again once the paste is refused", async () => {
    expect.soft({ idle, fast, after: await rpm(), problems }).toEqual({ idle: [2], fast: [16], after: [2], problems: [] });
  });
});

test("Enter on words the browser put back on back/forward asks for their rows and shows them", async ({ openLanding }) => {
  // What a browser may do on a fresh back/forward load: the field's text is back, and no input
  // event fired. Playwright's Chromium can't be made to, so the check puts the text back and fires
  // pageshow itself.
  const { page, suggests, submits, problems } = await openLanding();
  await page.evaluate(() => {
    (document.getElementById("url") as HTMLInputElement).value = "blinding lights";
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: false }));
  });
  await page.focus("#url");
  await page.keyboard.press("Enter");
  await rowsShow(page);
  expect({ suggests, shown: (await shownRows(page)).length, submits, problems }).toEqual({ suggests: ["blinding lights"], shown: 5, submits: [], problems: [] });
});

test('a busy paste box shown again from the back/forward cache is empty and ready: it no longer says "bopping", its record turns at 2 rpm, typed words get suggestions and Enter posts the highlighted row', async ({ openLanding, site }) => {
  // The page left for the bop page is busy, and the bfcache gives it back as it was left. Here the
  // post is never answered, so the box stays busy; the check fires pageshow itself, as a real
  // back/forward in Playwright's Chromium may give a fresh page instead.
  const neverAnswered = new Promise(() => {});
  const { page, posts, suggests, problems } = await openLanding({ held: neverAnswered });
  await page.fill("#url", SPOTIFY_LINK);
  await page.keyboard.press("Enter");
  await page.clock.runFor(RECORD_SETTLES);
  const busy = await page.locator("form.convert").evaluate((form) => form.classList.contains("busy"));
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await page.clock.runFor(RECORD_SETTLES);
  const restored = await page.locator("form.convert").evaluate((form: HTMLFormElement) => ({ busy: form.classList.contains("busy"), bopping: form.querySelector(".bopping")!.checkVisibility(), text: (form.elements.namedItem("url") as HTMLInputElement).value }));
  const rpm = await turning(page, ".deck .platter");
  await page.fill("#url", "");
  await typeUntilSuggested(page, "blinding lig");
  const shown = (await shownRows(page)).length;
  await page.keyboard.press("Enter");
  await expect.poll(() => posts.length).toBe(2);
  expect({ busy, restored, rpm, shown, suggests, second: posts[1], problems }).toEqual({ busy: true, restored: { busy: false, bopping: false, text: "" }, rpm: [2], shown: 5, suggests: ["blinding lig"], second: { by: "script", url: site.SUGGESTED_ROWS[0]!.link }, problems: [] });
});
