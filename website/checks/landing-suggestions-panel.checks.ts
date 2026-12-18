import { RULES } from "../src/look";
import {
  DESKTOP_WITH_A_MOUSE,
  REFUSED,
  SCREENS,
  SPOTIFY_LINK,
  expect,
  held,
  highlighted,
  paste,
  serveCover,
  test,
  typeUntilSuggested,
} from "./pages";

// The phone's pick, where the rows are drawn upward and the arrow keys follow them, is in landing-keyboard-suggestions.checks.ts.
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
        return (cover as HTMLImageElement).naturalWidth > 0 ? "the cover" : "loading";
      }),
    );
  await expect.poll(covers).toEqual(["drawn", "the cover", "drawn", "drawn", "drawn"]);
  await page.clock.runFor(RULES.sleeveCoverApart * RULES.suggestionCoverTries + 1_000);
  await expect
    .poll(async () => ({ tries: fails.tries, covers: await covers() }))
    .toEqual({ tries: RULES.suggestionCoverTries, covers: ["drawn", "the cover", "drawn", "drawn", "drawn"] });
});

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
