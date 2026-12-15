import { describe, expect, it } from "vitest";
import autoOpen from "@boppin/bop/cases/auto-open.json";
import boppinLinkAddresses from "@boppin/bop/cases/boppin-link-addresses.json";
import liveLinks from "@boppin/bop/cases/live-links.json";
import savedMusicAppFirst from "@boppin/catalog/cases/saved-music-app-first.json";
import linkRow from "@boppin/paste/cases/link-row.json";
import refusalSentences from "@boppin/paste/cases/refusal-sentences.json";
import songSearchLetters from "@boppin/paste/cases/song-search-letters.json";
import theWait from "@boppin/paste/cases/the-wait.json";
import type { Language } from "@boppin/texts/website";
import type { Bop } from "@boppin/bop";
import { BOP_PAGE_RULES, type ButtonShows } from "../src/bop-page-rules";
import { musicAppsToShow } from "../src/music-app-order";
import { pasteBoxData } from "../src/paste-box";
import { PASTE_BOX_RULES, type Arrived, type OnArrival } from "../src/paste-box-rules";
import { suggestionsData } from "../src/suggestions";
import { bopPageDecision } from "../src/saved-music-app";
import { TURNTABLE } from "../src/turntable";
import { WAIT_RULES, type Told, type Wait } from "../src/wait-rules";

// The rule cases boppin.de shares with the boppin apps: each function the pages run is checked
// against every case of its rule. A case is one line, and so is its test's name.

declare global {
  interface ImportMeta {
    glob(pattern: string): Record<string, unknown>;
  }
}

const READ = ["../../libs/bop/cases/auto-open.json", "../../libs/bop/cases/boppin-link-addresses.json", "../../libs/bop/cases/live-links.json", "../../libs/catalog/cases/saved-music-app-first.json", "../../libs/paste/cases/link-row.json", "../../libs/paste/cases/refusal-sentences.json", "../../libs/paste/cases/song-search-letters.json", "../../libs/paste/cases/the-wait.json"];

// A rule case the website doesn't read would let boppin.de drift from it unseen.
it("reads every rule case in the libraries", () => {
  expect(Object.keys(import.meta.glob("../../libs/*/cases/*.json")).sort()).toEqual(READ);
});

interface Rule<Case> {
  rule: string;
  cases: (Case & { builds: string[] })[];
}

const quoted = (value: unknown): string => JSON.stringify(value);

// Each case names the builds that follow it: boppin.de runs only its own.
function eachCase<Case>({ rule, cases: all }: Rule<Case>, says: (one: Case) => string, check: (one: Case) => void): void {
  const cases = all.filter(({ builds }) => builds.includes("website"));
  describe(rule, () => {
    it("has cases", () => {
      expect(cases.length).toBeGreaterThan(0);
    });
    it.each(cases.map((one) => [says(one), one] as const))("%s", (_, one) => check(Object.fromEntries(Object.entries(one).filter(([key]) => key !== "builds")) as Case));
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

// boppin.de writes these sentences itself, from the texts the page carries: the Worker writes the rest.
const WRITTEN_HERE: Record<string, (language: Language) => string | undefined> = {
  musicAppNotAnswering: (language) => pasteBoxData(language)["give-up"],
  songSearchShort: (language) => suggestionsData(language)["note-short"],
  songSearchLimit: (language) => suggestionsData(language)["note-limit"],
  songSearchDown: (language) => suggestionsData(language)["note-down"],
};

eachCase(
  refusalSentences as Rule<{ code: string; on: string; en: string; de: string }>,
  ({ code, on, en }) => `${code} on ${on} → ${quoted(en)}`,
  ({ code, en, de }) => expect({ en: WRITTEN_HERE[code]?.("en"), de: WRITTEN_HERE[code]?.("de") }).toEqual({ en, de }),
);

const DEEZER_TRACK = "https://www.deezer.com/track/14408104";
const BOP_WITH_DEEZERS_REAL_LINK: Bop = {
  recording: { id: "Ab3dE9xZ", isrc: null, title: "Never Gonna Give You Up", artist: "Rick Astley", album: null, durationMs: null, artworkUrl: null, createdAt: 1, checkedAt: 1 },
  links: [{ musicApp: "deezer", trackId: "14408104", url: DEEZER_TRACK, match: "isrc" }],
};

// boppin.de runs the cases of a bop page's address: a claimed one may Auto-open, as in the boppin app.
eachCase(
  boppinLinkAddresses as Rule<{ address: string; is: "claimed" | "opened without Auto-open" | "left to the browser" }>,
  ({ address, is }) => `${address} → ${is}`,
  ({ address, is }) => {
    const request = new Request(address, { headers: { Cookie: "saved-music-app=deezer", "User-Agent": "Mozilla/5.0 (Macintosh) Safari/604.1" } });
    const decision = bopPageDecision(request, new URL(request.url), BOP_WITH_DEEZERS_REAL_LINK);
    const autoOpens = decision instanceof Response && decision.headers.get("Location") === DEEZER_TRACK;
    expect(autoOpens ? "claimed" : "opened without Auto-open").toBe(is);
  },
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

type Comes = "the bop" | "a refusal" | "a refusal that can be tried again" | "Back" | "Try again" | "a change to the box" | "a newer paste" | "a tap on the record";
type WaitCase = {
  starts: "paste" | "pick" | "Claimed link" | "Claimed link, Saved music app" | null;
  then: { atS: number; comes: Comes; to?: number }[];
  atS: number;
  is: Wait["is"];
  box: string | null;
  ink: "grey" | "full" | null;
  asksFor: string | null;
  note: "the reason" | "musicAppNotAnswering" | null;
  tryAgain: boolean;
  told: (Told | "boppinTakingAWhile" | "openingIn")[];
  turnsPerMinute: number;
};

// The cases name what the box holds and what a wait asks for, and those words are the texts here.
const REASON = "the reason";
eachCase(
  theWait as Rule<WaitCase>,
  ({ starts, then, atS }) => `${starts ?? "no wait"}${then.map(({ atS: at, comes, to }) => `, ${comes}${to === undefined ? "" : ` to wait ${to}`} at ${at} s`).join("")}, at ${atS} s`,
  ({ starts, then, atS, ...holds }) => {
    let wait = WAIT_RULES.atRest("");
    if (starts === "paste") wait = WAIT_RULES.start(wait, 0, "the paste", "the paste");
    if (starts === "pick") wait = WAIT_RULES.start(WAIT_RULES.atRest("the typed words"), 0, "the typed words", "the pick");
    let tapped = false;
    for (const { atS: at, comes, to } of then) {
      const now = at * 1000;
      wait = WAIT_RULES.clock(wait, now);
      const answeringWait = to ?? wait.wait;
      if (comes === "the bop") wait = WAIT_RULES.answer(wait, answeringWait, now, { bop: true });
      else if (comes === "a refusal" || comes === "a refusal that can be tried again") wait = WAIT_RULES.answer(wait, answeringWait, now, { refused: REASON, canRetry: comes !== "a refusal" });
      else if (comes === "Back") wait = WAIT_RULES.back(wait);
      else if (comes === "Try again") wait = WAIT_RULES.tryAgain(wait, now);
      else if (comes === "a change to the box") wait = WAIT_RULES.changed(wait, "the changed text");
      else if (comes === "a newer paste") wait = WAIT_RULES.start(wait, now, "the newer paste", "the newer paste");
      else tapped = !tapped;
    }
    wait = WAIT_RULES.clock(wait, atS * 1000);
    const shows = WAIT_RULES.shows(wait);
    const box = wait.is === "landed" ? null : wait.box === "" ? "nothing" : wait.box;
    expect({
      is: wait.is,
      box,
      ink: box === null || box === "nothing" ? null : shows.boxHeld ? "grey" : "full",
      asksFor: shows.waiting ? wait.asksFor : null,
      note: shows.note === null ? null : (shows.note.message ?? "musicAppNotAnswering"),
      tryAgain: shows.note?.tryAgain ?? false,
      told: wait.told,
      turnsPerMinute: TURNTABLE.turnsPerMinute({ waiting: shows.waiting, tapped, hovered: false }),
    }).toEqual(holds);
  },
);
