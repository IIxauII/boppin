import { describe, expect, it } from "vitest";
import autoOpen from "@boppin/bop/cases/auto-open.json";
import liveLinks from "@boppin/bop/cases/live-links.json";
import savedMusicAppFirst from "@boppin/catalog/cases/saved-music-app-first.json";
import linkRow from "@boppin/paste/cases/link-row.json";
import songSearchLetters from "@boppin/paste/cases/song-search-letters.json";
import { BOP_PAGE_RULES, type ButtonShows } from "../src/bop-page-rules";
import { musicAppsToShow } from "../src/music-app-order";
import { PASTE_BOX_RULES, type Arrived, type OnArrival } from "../src/paste-box-rules";

// The rule cases boppin.de shares with the boppin apps: each function the pages run is checked
// against every case of its rule. A case is one line, and so is its test's name.

declare global {
  interface ImportMeta {
    glob(pattern: string): Record<string, unknown>;
  }
}

const READ = ["../../libs/bop/cases/auto-open.json", "../../libs/bop/cases/live-links.json", "../../libs/catalog/cases/saved-music-app-first.json", "../../libs/paste/cases/link-row.json", "../../libs/paste/cases/song-search-letters.json"];

// A rule case the website doesn't read would let boppin.de drift from it unseen.
it("reads every rule case in the libraries", () => {
  expect(Object.keys(import.meta.glob("../../libs/*/cases/*.json")).sort()).toEqual(READ);
});

interface Rule<Case> {
  rule: string;
  cases: Case[];
}

const quoted = (value: unknown): string => JSON.stringify(value);

function eachCase<Case>({ rule, cases }: Rule<Case>, says: (one: Case) => string, check: (one: Case) => void): void {
  describe(rule, () => {
    it("has cases", () => {
      expect(cases.length).toBeGreaterThan(0);
    });
    it.each(cases.map((one) => [says(one), one] as const))("%s", (_, one) => check(one));
  });
}

eachCase(
  songSearchLetters as Rule<{ text: string; asks: string | null }>,
  ({ text, asks }) => `${quoted(text)} → ${asks === null ? "no songs asked for" : `songs asked for ${quoted(asks)}`}`,
  ({ text, asks }) => expect(PASTE_BOX_RULES.songsAskedFor(text)).toBe(asks),
);

eachCase(
  linkRow as Rule<{ text: string; arrived: Arrived; then: OnArrival }>,
  ({ text, arrived, then }) => `${quoted(text)} ${arrived} → ${then}`,
  ({ text, arrived, then }) => expect(PASTE_BOX_RULES.onArrival(text, arrived)).toBe(then),
);

const list = (ids: readonly string[]): string => `[${ids.join(", ")}]`;

eachCase(
  savedMusicAppFirst as Rule<{ savedMusicApp: string | null; workerOrder: string[]; shown: number; shows: string[]; moreApps: string[] }>,
  ({ savedMusicApp, workerOrder, shown, shows, moreApps }) =>
    `Saved music app ${savedMusicApp ?? "none"}, Worker order ${list(workerOrder)}, shown ${shown} → shows ${list(shows)}, More apps ${list(moreApps)}`,
  ({ savedMusicApp, workerOrder, shown, shows, moreApps }) => expect(musicAppsToShow(workerOrder, savedMusicApp, shown)).toEqual({ shows, moreApps }),
);

eachCase(
  autoOpen as Rule<{ savedMusicApp: string | null; who: "Receiver" | "Maker"; linkFor: string; link: "real" | "search"; foundAtS: number; then: "auto-open" | "show the bop page" }>,
  ({ savedMusicApp, who, linkFor, link, foundAtS, then }) => `Saved music app ${savedMusicApp ?? "none"}, ${who}, ${link} link for ${linkFor} found at ${foundAtS} s → ${then}`,
  ({ savedMusicApp, who, linkFor, link, foundAtS, then }) =>
    expect(BOP_PAGE_RULES.autoOpens({ savedMusicApp, maker: who === "Maker" }, { musicApp: linkFor, real: link === "real" }, foundAtS * 1000) ? "auto-open" : "show the bop page").toBe(then),
);

const ms = (seconds: number | null): number | null => (seconds === null ? null : seconds * 1000);

eachCase(
  liveLinks as Rule<{ musicApp: string; shows: ButtonShows; url: string; sentAtS: number | null; doneAtS: number | null; then: "real link" | "unchanged"; stopsListeningAtS: number }>,
  ({ musicApp, shows, url, sentAtS, doneAtS, then, stopsListeningAtS }) =>
    `${musicApp} shows ${shows}, ${sentAtS === null ? "nothing sent" : `${url} sent at ${sentAtS} s`}, done ${doneAtS === null ? "never" : `at ${doneAtS} s`} → ${then}, stops listening at ${stopsListeningAtS} s`,
  ({ musicApp, shows, url, sentAtS, doneAtS, then, stopsListeningAtS }) => {
    const sentAt = ms(sentAtS);
    const replaced = sentAt !== null && BOP_PAGE_RULES.replaces({ musicApp, url }, sentAt, ms(doneAtS), () => shows);
    expect({ then: replaced ? "real link" : "unchanged", stopsListeningAtS: BOP_PAGE_RULES.stopsListeningAt(ms(doneAtS)) / 1000 }).toEqual({ then, stopsListeningAtS });
  },
);
