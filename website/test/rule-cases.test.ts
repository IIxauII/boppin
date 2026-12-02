import { describe, expect, it } from "vitest";
import savedMusicAppFirst from "@boppin/catalog/cases/saved-music-app-first.json";
import linkRow from "@boppin/paste/cases/link-row.json";
import songSearchLetters from "@boppin/paste/cases/song-search-letters.json";
import { musicAppsToShow } from "../src/music-app-order";
import { PASTE_BOX_RULES, type Arrived, type OnArrival } from "../src/paste-box-rules";

// The rule cases boppin.de shares with the boppin apps: each function the pages run is checked
// against every case of its rule. A case is one line, and so is its test's name.

declare global {
  interface ImportMeta {
    glob(pattern: string): Record<string, unknown>;
  }
}

const READ = ["../../libs/catalog/cases/saved-music-app-first.json", "../../libs/paste/cases/link-row.json", "../../libs/paste/cases/song-search-letters.json"];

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
