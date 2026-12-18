import { expect, type Page } from "@playwright/test";
import { TIMES } from "../src/look";

export const REFUSED =
  "boppin doesn't know that site. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.";
export const NOT_ANSWERING = "A music service isn't answering right now. Try again in a minute.";

// Where its script runs, the landing page's clock stands still from the start. In real time, keys
// typed on a busy runner can come further apart than the pause that sends a suggestion call, and a
// check that counts the calls then fails for it.

/** Types on like a person: a key every 60 ms of the page's clock, quicker than the pause that sends a call. */
export async function keys(page: Page, text: string) {
  for (const key of text) {
    await page.keyboard.type(key);
    await page.clock.runFor(60);
  }
}

export async function type(page: Page, text: string) {
  await page.focus("#url");
  await keys(page, text);
}

/** The pause in typing that sends a suggestion call. */
export const pause = (page: Page) => page.clock.runFor(TIMES.suggestionsPause);

/** A real paste: the text goes through the clipboard and Ctrl+V into the focused paste box. */
export async function paste(page: Page, text: string) {
  await page.evaluate((value) => navigator.clipboard.writeText(value), text);
  await page.focus("#url");
  await page.keyboard.press("ControlOrMeta+V");
  // The paste box looks at a paste in a timeout of its own.
  await page.clock.runFor(1);
}

const ROWS = ".suggest:not([hidden]) [role=option]";
export const rowsShow = (page: Page) => expect(page.locator(ROWS).first()).toBeVisible();

/** Types, pauses, and waits for the suggestions for that text to show. */
export async function typeUntilSuggested(page: Page, text: string) {
  await type(page, text);
  await pause(page);
  await expect(page.locator(`.suggest[data-words="${text}"]`)).toBeVisible();
}

export const shownRows = (page: Page) =>
  page
    .locator(ROWS)
    .evaluateAll((all: readonly HTMLElement[]) =>
      all.map((row) => ({ link: row.dataset.link, on: row.getAttribute("aria-selected") === "true" }) as const),
    );
export const highlighted = async (page: Page) => (await shownRows(page)).findIndex((row) => row.on);
/** The row of a link that didn't come by paste: what it says, the text it holds, and whether it is highlighted. */
export const linkRows = (page: Page) =>
  page.locator(ROWS).evaluateAll((all: readonly HTMLElement[]) =>
    all.map(
      (row) =>
        ({
          says: row.querySelector(".song-title")!.textContent,
          text: row.querySelector(".song-artist")!.textContent,
          on: row.getAttribute("aria-selected") === "true",
        }) as const,
    ),
  );

/** The note the panel shows, "" when none shows, and what a screen reader is told. */
export const shownNote = (page: Page) =>
  page.evaluate(() => document.querySelector(".suggest:not([hidden]) .note:not([hidden])")?.textContent ?? "");
export const toldNote = (page: Page) =>
  page.evaluate(() => document.querySelector("form.convert .suggest-status[role=status]")?.textContent ?? null);

export const FINDING = "Finding songs";
export const NO_SONG = "No song found. Try other words, or paste a link.";
export const SPOTIFY_LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
export const BOP_BUTTON = "form.convert button[type=submit]";
