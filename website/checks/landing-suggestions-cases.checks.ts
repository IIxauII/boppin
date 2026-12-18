import type { Page } from "@playwright/test";
import suggestionsCases from "@boppin/paste/cases/suggestions.json" with { type: "json" };
import { TEXTS } from "@boppin/texts/website";
import { TIMES } from "../src/look";
import { expect, held, pause, runOn, test, type } from "./pages";

type SuggestionsCase = {
  readonly builds: readonly string[];
  readonly then: ReadonlyArray<{ readonly comes: string; readonly text?: string }>;
  readonly shows: string;
  readonly box: string;
  readonly asked: readonly string[];
};

/** What the Suggestions show, by the names suggestions.json gives it. */
const suggestionsShow = (page: Page) =>
  page.evaluate(
    (says: Readonly<Record<"rows" | "notes", Readonly<Record<string, string>>>>) => {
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
  for (const { then, shows, box, asked } of (suggestionsCases.cases as readonly SuggestionsCase[]).filter(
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
