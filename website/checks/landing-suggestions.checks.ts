import type { Page } from "@playwright/test";
import suggestionsCases from "@boppin/paste/cases/suggestions.json" with { type: "json" };
import { TEXTS } from "@boppin/texts/website";
import { RULES, TIMES } from "../src/look";
import {
  DESKTOP_WITH_A_MOUSE,
  FINDING,
  NO_SONG,
  REFUSED,
  SCREENS,
  SPOTIFY_LINK,
  expect,
  held,
  highlighted,
  keys,
  paste,
  pause,
  rowsShow,
  runOn,
  serveCover,
  shownNote,
  shownRows,
  test,
  toldNote,
  type,
  typeUntilSuggested,
} from "./pages";

const KEEP_TYPING = "Keep typing: a song search needs 3 letters.";
const NO_OPTION = { options: 0, expanded: "false", active: null };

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

// The phone's pick, where the rows are drawn upward and the arrow keys follow them, is in landing-first-screen.checks.ts.
test(`the combobox and its arrow keys on ${DESKTOP_WITH_A_MOUSE.name}`, async ({ openLanding, site }) => {
  const { page, submits } = await openLanding({ viewport: DESKTOP_WITH_A_MOUSE.viewport });
  await typeUntilSuggested(page, "blinding lig");
  const box = page.getByRole("combobox", { name: "Song link" });
  const listbox = page.getByRole("listbox", { name: "Songs" });
  await test.step("the box is a combobox that controls an open listbox of every row, each named by its title and artist", async () => {
    const named = [];
    for (const row of site.SUGGESTED_ROWS)
      named.push(await listbox.getByRole("option", { name: `${row.title} ${row.artist}` }).count());
    expect.soft(await box.getAttribute("aria-expanded")).toBe("true");
    expect.soft(await box.getAttribute("aria-controls")).toBe(await listbox.getAttribute("id"));
    expect.soft(named).toEqual([1, 1, 1, 1, 1]);
  });
  await test.step("arrow keys move the highlight through every row and wrap, and the box points at it", async () => {
    const walk = [];
    for (const key of ["ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown", "ArrowUp"]) {
      await page.keyboard.press(key);
      walk.push(await highlighted(page));
    }
    const active = await box.getAttribute("aria-activedescendant");
    const activeLink = await page.evaluate(
      (id) => document.querySelector<HTMLElement>(`[id="${id ?? ""}"]`)?.dataset.link ?? null,
      active,
    );
    expect.soft({ walk, activeLink }).toEqual({ walk: [1, 2, 3, 4, 0, 4], activeLink: site.SUGGESTED_ROWS[4]!.link });
  });
  await test.step("Enter picks the row the arrow keys reached", async () => {
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect.poll(() => submits).toEqual([site.SUGGESTED_ROWS[3]!.link]);
  });
});

test("hovering moves the highlight, and a click picks the row", async ({ openLanding, site }) => {
  const { page, submits } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  const third = page.locator(`.suggest [data-link="${site.SUGGESTED_ROWS[2]!.link}"]`);
  await third.hover();
  const hovered = await highlighted(page);
  await third.click();
  await expect.poll(() => submits).toEqual([site.SUGGESTED_ROWS[2]!.link]);
  expect(hovered).toBe(2);
});

test("Escape closes the suggestions, an arrow key opens them again, and leaving the box keeps them open while it holds the words", async ({
  openLanding,
}) => {
  const { page, submits } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Escape");
  const closed = await page.locator(".suggest").isHidden();
  await page.keyboard.press("ArrowDown");
  const reopened = await page.locator(".suggest").isVisible();
  await page.evaluate(() => {
    document.querySelector<HTMLElement>("#url")!.blur();
  });
  await page.clock.runFor(500);
  expect({ closed, reopened, blurred: await page.locator(".suggest").isVisible(), submits }).toEqual({
    closed: true,
    reopened: true,
    blurred: true,
    submits: [],
  });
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

test("a Suggestion's cover is tried as often as its rule says: one that fails each try, or none, shows the drawn record, and one that loads shows", async ({
  openLanding,
  site,
}) => {
  const FAILS = "https://e-cdns-images.dzcdn.net/images/cover/fails/250x250-000000-80-0-0.jpg";
  const LOADS = "https://e-cdns-images.dzcdn.net/images/cover/loads/250x250-000000-80-0-0.jpg";
  const rows = site.SUGGESTED_ROWS.map((row, index) => ({
    ...row,
    cover: index === 0 ? FAILS : index === 1 ? LOADS : null,
  }));
  const { page } = await openLanding({ suggest: () => ({ rows, delay: 0 }) });
  const fails = await serveCover(page, FAILS, () => true);
  await serveCover(page, LOADS);
  await typeUntilSuggested(page, "blinding lig");
  const covers = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".suggest [role=option] .song-cover")].map((cover) => {
        if (cover.classList.contains("drawn"))
          return getComputedStyle(cover).backgroundImage.startsWith("radial-gradient") ? "drawn" : "drawn, unseen";
        return cover instanceof HTMLImageElement && cover.naturalWidth > 0 ? "the cover" : "loading";
      }),
    );
  await expect.poll(covers).toEqual(["drawn", "the cover", "drawn", "drawn", "drawn"]);
  await page.clock.runFor(RULES.sleeveCoverApart * RULES.suggestionCoverTries + 1_000);
  await expect
    .poll(async () => ({ tries: fails.tries, covers: await covers() }))
    .toEqual({ tries: RULES.suggestionCoverTries, covers: ["drawn", "the cover", "drawn", "drawn", "drawn"] });
});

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
  ["limit", "Hold your horses. Try again in a minute, or paste a link.", "past the visitor limit"],
  [
    "down",
    "Song search isn't working right now. Try again in a minute, or paste a link.",
    "while Deezer isn't answering",
  ],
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

for (const screen of SCREENS) {
  const wide = screen === DESKTOP_WITH_A_MOUSE;
  test(`on ${screen.name}, over the record, the suggestions float ${wide ? "under" : "above"} the box and on top, and nothing on the page moves`, async ({
    openLanding,
  }) => {
    const { page } = await openLanding({ screen });
    const where = () =>
      page.locator(".field, .deck, .hero .wordmark").evaluateAll((all) =>
        all
          .map((element) => {
            const r = element.getBoundingClientRect();
            return [r.x, r.y, r.width, r.height].map((edge) => Math.round(edge)).join(",");
          })
          .join(" "),
      );
    await page.focus("#url");
    const before = await where();
    await typeUntilSuggested(page, "blinding lig");
    // In real time, as the page's styles move things in it: anything the panel moves has moved within this.
    await page.waitForTimeout(700);
    const panel = await page.locator(".suggest").evaluate((element) => {
      const r = element.getBoundingClientRect();
      const field = document.querySelector(".field")!.getBoundingClientRect();
      const middle = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return {
        gap: Math.round(r.top > field.bottom ? r.top - field.bottom : field.top - r.bottom),
        under: r.top > field.bottom,
        onTop: !!middle && element.contains(middle),
      };
    });
    expect({ after: await where(), scrolled: await page.evaluate(() => window.scrollY), panel }).toEqual({
      after: before,
      scrolled: 0,
      panel: { gap: 8, under: wide, onTop: true },
    });
  });
}

test(`on ${DESKTOP_WITH_A_MOUSE.name}, in a window too short for the rows under the box, they scroll into view, the box stays in sight, and the arrow keys reach the last row`, async ({
  openLanding,
}) => {
  const { page } = await openLanding({ viewport: { width: DESKTOP_WITH_A_MOUSE.viewport.width, height: 420 } });
  await typeUntilSuggested(page, "blinding lig");
  const height = await page.evaluate(() => window.innerHeight);
  await expect(async () => {
    const fit = await page.evaluate(() => ({
      panel: Math.round(document.querySelector(".suggest")!.getBoundingClientRect().bottom),
      box: Math.round(document.querySelector("#url")!.getBoundingClientRect().top),
    }));
    expect(fit.panel).toBeLessThanOrEqual(height);
    expect(fit.box).toBeGreaterThanOrEqual(0);
  }).toPass();
  await page.keyboard.press("ArrowUp");
  expect(
    await page
      .locator(".suggest [role=option]:last-child")
      .evaluate((row) => Math.round(row.getBoundingClientRect().bottom)),
  ).toBeLessThanOrEqual(height);
});

type SuggestionsCase = {
  builds: string[];
  then: { comes: string; text?: string }[];
  shows: string;
  box: string;
  asked: string[];
};

/** What the Suggestions show, by the names suggestions.json gives it. */
const suggestionsShow = (page: Page) =>
  page.evaluate(
    (says) => {
      const panel = document.querySelector<HTMLElement>(".suggest")!;
      if (panel.hidden !== false) return "nothing";
      const linkRow = panel.querySelector("#suggest-link .song-title")?.textContent;
      if (linkRow !== undefined && linkRow !== "") return says.rows[linkRow] ?? linkRow;
      if (panel.querySelector("[role=option]")) return "songs";
      const note = panel.querySelector(".note:not([hidden])")?.textContent ?? "";
      return says.notes[note] ?? note;
    },
    {
      rows: { [TEXTS.en.songSearchLinkRow]: "link row", [TEXTS.en.songSearchIsrcRow]: "isrc row" },
      notes: { [TEXTS.en.songSearchNone]: "songSearchNone" },
    },
  );

/** Types on to `text`, or takes back what the box holds more. */
async function typeTo(page: Page, text: string) {
  const holds = await page.inputValue("#url");
  if (text.startsWith(holds)) return type(page, text.slice(holds.length));
  for (let left = holds.length; left > text.length; left--) {
    await page.keyboard.press("Backspace");
    await page.clock.runFor(60);
  }
}

// What suggestionRules has no say in, the page alone does: it could close the Suggestions as the box loses the focus, and
// its timer is the pause. suggestions.json's entries for both run here.
for (const [rule, step] of [
  ["losing the focus keeps the Suggestions", "losing the focus"],
  ["white space typed during the typing pause starts the pause again", "most of the pause"],
] as const) {
  for (const { then, shows, box, asked } of (suggestionsCases.cases as SuggestionsCase[]).filter(
    ({ builds, then: steps }) => builds.includes("website") && steps.some(({ comes }) => comes === step),
  )) {
    test(`${rule}: ${then.map(({ comes, text }) => (text === undefined ? comes : `${comes} ${JSON.stringify(text)}`)).join(", ")} → shows ${shows}`, async ({
      openLanding,
      site,
    }) => {
      const answer = held();
      const { page, suggests } = await openLanding({
        suggest: () => ({
          rows: then.some(({ comes }) => comes === "songs") ? site.SUGGESTED_ROWS : [],
          delay: answer.until,
        }),
      });
      for (const { comes, text } of then) {
        if (comes === "typed") await typeTo(page, text!);
        else if (comes === "the pause") await pause(page);
        else if (comes === "most of the pause") await runOn(page, (TIMES.suggestionsPause * 2) / 3);
        else if (comes === "songs" || comes === "no songs") {
          answer.release();
          await expect.poll(() => suggestionsShow(page)).toBe(comes === "songs" ? "songs" : "songSearchNone");
        } else if (comes === "losing the focus") {
          await page.evaluate(() => {
            document.querySelector<HTMLElement>("#url")!.blur();
          });
          await runOn(page, 500);
        } else if (comes === "getting the focus") await page.focus("#url");
        else throw new Error(`no step ${comes}`);
      }
      await expect
        .poll(async () => ({ shows: await suggestionsShow(page), box: await page.inputValue("#url"), asked: suggests }))
        .toEqual({ shows, box, asked });
    });
  }
}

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
