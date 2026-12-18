import { describe, expect, it } from "vitest";
import autoOpen from "@boppin/bop/cases/auto-open.json";
import boppinLinkAddresses from "@boppin/bop/cases/boppin-link-addresses.json";
import covers from "@boppin/bop/cases/covers.json";
import liveLinks from "@boppin/bop/cases/live-links.json";
import songLine from "@boppin/bop/cases/song-line.json";
import nextTime from "@boppin/catalog/cases/next-time.json";
import savedMusicAppFirst from "@boppin/catalog/cases/saved-music-app-first.json";
import savedMusicAppListed from "@boppin/catalog/cases/saved-music-app-listed.json";
import linkRow from "@boppin/paste/cases/link-row.json";
import longestPaste from "@boppin/paste/cases/longest-paste.json";
import refusalSentences from "@boppin/paste/cases/refusal-sentences.json";
import songSearchLetters from "@boppin/paste/cases/song-search-letters.json";
import suggestions from "@boppin/paste/cases/suggestions.json";
import theWait from "@boppin/paste/cases/the-wait.json";
import type { Language } from "@boppin/texts/website";
import type { Bop } from "@boppin/bop";
import { BOP_PAGE_RULES, type ButtonShows } from "../src/bop-page-rules";
import { songLine as writeSongLine } from "../src/bop-page";
import { COVER_RULES, type Cover, type CoverFor } from "../src/cover-rules";
import { musicAppsToShow } from "../src/music-app-order";
import { pasteBoxData } from "../src/paste-box";
import { PASTE_BOX_RULES, type Arrived, type OnArrival } from "../src/paste-box-rules";
import { SUGGESTION_RULES, type Holds } from "../src/suggestion-rules";
import { suggestionsData } from "../src/suggestions";
import {
  ASKED_PATH,
  bopPageDecision,
  changeDecision,
  settingsDecision,
  SETTINGS_PATH,
  type BopPageView,
} from "../src/saved-music-app";
import { SAVE_OFFER_RULES } from "../src/save-offer-rules";
import { TURNTABLE } from "../src/turntable";
import { WAIT_RULES, type Told, type Wait } from "../src/wait-rules";
import { DEEZER_TRACK, DEEZERS_REAL_LINK, RECORDING } from "./bops";

// The rule cases boppin.de shares with the boppin apps: each function the pages run is checked
// against every case of its rule. A case's test is named in one line.

declare global {
  interface ImportMeta {
    glob(
      pattern: string,
      options: { eager: true; import: "default" },
    ): Record<string, { cases: { builds: string[] }[] }>;
  }
}

const READ = [
  "../../libs/bop/cases/auto-open.json",
  "../../libs/bop/cases/boppin-link-addresses.json",
  "../../libs/bop/cases/covers.json",
  "../../libs/bop/cases/live-links.json",
  "../../libs/bop/cases/song-line.json",
  "../../libs/catalog/cases/next-time.json",
  "../../libs/catalog/cases/saved-music-app-first.json",
  "../../libs/catalog/cases/saved-music-app-listed.json",
  "../../libs/paste/cases/link-row.json",
  "../../libs/paste/cases/longest-paste.json",
  "../../libs/paste/cases/refusal-sentences.json",
  "../../libs/paste/cases/song-search-letters.json",
  "../../libs/paste/cases/suggestions.json",
  "../../libs/paste/cases/the-wait.json",
];

// A rule case the website follows but doesn't read would let boppin.de drift from it unseen.
it("reads every rule case in the libraries that names the website", () => {
  const files = import.meta.glob("../../libs/*/cases/*.json", { eager: true, import: "default" });
  const followed = Object.entries(files).filter(([, { cases }]) =>
    cases.some(({ builds }) => builds.includes("website")),
  );
  expect(followed.map(([path]) => path).toSorted()).toEqual(READ);
});

interface Rule<Case> {
  rule: string;
  cases: (Case & { builds: string[] })[];
}

const quoted = (value: unknown): string => JSON.stringify(value);

// Each case names the builds that follow it: boppin.de runs only its own. `name` stands nowhere else in this
// file: ../tools/scenarios.ts looks for a scenario's words anywhere in it, so it would take others for a test that is gone.
function eachCase<Case>(
  name: string,
  { rule, cases: all }: Rule<Case>,
  says: (one: Case) => string,
  check: (one: Case) => void,
): void {
  const cases = all.filter(({ builds }) => builds.includes("website"));
  describe(`${name}: ${rule}`, () => {
    it("has cases", () => {
      expect(cases.length).toBeGreaterThan(0);
    });
    it.each(cases.map((one) => [says(one), one] as const))("%s", (_, one) => {
      check(Object.fromEntries(Object.entries(one).filter(([key]) => key !== "builds")) as Case);
    });
  });
}

eachCase(
  "the song search's letters (song-search-letters.json)",
  songSearchLetters as Rule<{ text: string; asks: string | null }>,
  ({ text, asks }) => `${quoted(text)} → ${asks === null ? "no songs asked for" : `songs asked for ${quoted(asks)}`}`,
  ({ text, asks }) => {
    expect(PASTE_BOX_RULES.songsAskedFor(text)).toBe(asks);
  },
);

eachCase(
  "a link's row (link-row.json)",
  linkRow as Rule<{ text: string; arrived: Arrived; then: OnArrival }>,
  ({ text, arrived, then }) => `${quoted(text)} ${arrived} → ${then}`,
  ({ text, arrived, then }) => {
    expect(PASTE_BOX_RULES.onArrival(text, arrived)).toBe(then);
  },
);

const list = (ids: readonly string[]): string => `[${ids.join(", ")}]`;

eachCase(
  "the Saved music app first (saved-music-app-first.json)",
  savedMusicAppFirst as Rule<{
    savedMusicApp: string | null;
    workerOrder: string[];
    shown: number;
    shows: string[];
    moreApps: string[];
  }>,
  ({ savedMusicApp, workerOrder, shown, shows, moreApps }) =>
    `Saved music app ${savedMusicApp ?? "none"}, Worker order ${list(workerOrder)}, shown ${shown} → shows ${list(shows)}, More apps ${list(moreApps)}`,
  ({ savedMusicApp, workerOrder, shown, shows, moreApps }) => {
    expect(musicAppsToShow(workerOrder, savedMusicApp, shown)).toEqual({ shows, moreApps });
  },
);

type Away = { leftAtS: number; backAtS: number } | null;
const ms = (seconds: number | null): number | null => (seconds === null ? null : seconds * 1000);
const awayFor = (away: Away): string => (away === null ? "" : `, away from ${away.leftAtS} s to ${away.backAtS} s`);

// An entry whose link is taken as the person comes back reached the page while they were away: here as they left.
eachCase(
  "Auto-open (auto-open.json)",
  autoOpen as Rule<{
    savedMusicApp: string | null;
    who: "Receiver" | "Maker";
    linkFor: string;
    link: "real" | "search";
    foundAtS: number;
    away: Away;
    then: "auto-open" | "show the bop page";
  }>,
  ({ savedMusicApp, who, linkFor, link, foundAtS, away, then }) =>
    `Saved music app ${savedMusicApp ?? "none"}, ${who}, ${link} link for ${linkFor} found at ${foundAtS} s${awayFor(away)} → ${then}`,
  ({ savedMusicApp, who, linkFor, link, foundAtS, away, then }) => {
    const reachedAtS = away !== null && foundAtS === away.backAtS ? away.leftAtS : foundAtS;
    const takenAt = BOP_PAGE_RULES.takesAt(reachedAtS * 1000, ms(away?.leftAtS ?? null), ms(away?.backAtS ?? null));
    const opens =
      takenAt !== null &&
      BOP_PAGE_RULES.autoOpens(
        { savedMusicApp, maker: who === "Maker" },
        { musicApp: linkFor, real: link === "real" },
        takenAt,
      );
    expect(opens ? "auto-open" : "show the bop page").toBe(then);
  },
);

// boppin.de writes these sentences itself, from the texts the page carries: the Worker writes the rest.
const WRITTEN_HERE: Record<string, (language: Language) => string | undefined> = {
  musicAppNotAnswering: (language) => pasteBoxData(language)["give-up"],
  songSearchShort: (language) => suggestionsData(language)["note-short"],
  songSearchLimit: (language) => suggestionsData(language)["note-limit"],
  songSearchDown: (language) => suggestionsData(language)["note-down"],
};

eachCase(
  "the refusal sentences (refusal-sentences.json)",
  refusalSentences as Rule<{ code: string; on: string; en: string; de: string }>,
  ({ code, on, en }) => `${code} on ${on} → ${quoted(en)}`,
  ({ code, en, de }) => {
    expect({ en: WRITTEN_HERE[code]?.("en"), de: WRITTEN_HERE[code]?.("de") }).toEqual({ en, de });
  },
);

const BOP_WITH_DEEZERS_REAL_LINK: Bop = { recording: RECORDING, links: [DEEZERS_REAL_LINK] };

// boppin.de runs the cases of a bop page's address: a claimed one may Auto-open, as in the boppin app.
eachCase(
  "the boppin link addresses (boppin-link-addresses.json)",
  boppinLinkAddresses as Rule<{ address: string; is: "claimed" | "opened without Auto-open" | "left to the browser" }>,
  ({ address, is }) => `${address} → ${is}`,
  ({ address, is }) => {
    const request = new Request(address, {
      headers: { Cookie: "saved-music-app=deezer", "User-Agent": "Mozilla/5.0 (Macintosh) Safari/604.1" },
    });
    const decision = bopPageDecision(request, new URL(request.url), BOP_WITH_DEEZERS_REAL_LINK);
    const autoOpens = decision instanceof Response && decision.headers.get("Location") === DEEZER_TRACK;
    expect(autoOpens ? "claimed" : "opened without Auto-open").toBe(is);
  },
);

eachCase(
  "Live links (live-links.json)",
  liveLinks as Rule<{
    musicApp: string;
    shows: ButtonShows;
    type: string;
    url: string;
    sentAtS: number | null;
    doneAtS: number | null;
    shownAtS: number;
    away: (Away & { socket: "closes" | "stays open" }) | null;
    asksAtS: number | null;
    answeredAtS: number | null;
    then: "real link" | "unchanged";
    stopsListeningAtS: number;
  }>,
  ({ musicApp, shows, type, url, sentAtS, doneAtS, away, answeredAtS, then, stopsListeningAtS }) =>
    `${musicApp} shows ${shows}, ${sentAtS === null ? "nothing sent" : `${url} sent in a ${type} message at ${sentAtS} s`}, done ${doneAtS === null ? "never" : `at ${doneAtS} s`}${awayFor(away)}${away === null ? "" : `, the socket ${away.socket}`}${answeredAtS === null ? "" : `, answered at ${answeredAtS} s`} → ${then}, stops listening at ${stopsListeningAtS} s`,
  // boppin.de counts from when the page starts loading, so when it showed changes nothing here.
  ({ musicApp, shows, type, url, sentAtS, doneAtS, away, asksAtS, answeredAtS, then, stopsListeningAtS }) => {
    const doneAt = ms(doneAtS);
    const asksAt =
      away !== null && BOP_PAGE_RULES.asksOnComingBack(away.backAtS * 1000, doneAt) ? away.backAtS * 1000 : null;
    const link = { musicApp, url };
    const missed =
      away !== null &&
      away.socket === "closes" &&
      sentAtS !== null &&
      sentAtS >= away.leftAtS &&
      sentAtS < away.backAtS;
    const reaches: { links: unknown[]; at: number } | null =
      sentAtS === null
        ? null
        : missed
          ? asksAt === null
            ? null
            : { links: [link], at: answeredAtS! * 1000 }
          : { links: BOP_PAGE_RULES.linksIn({ type, links: [link] }), at: sentAtS * 1000 };
    const replaced =
      reaches !== null && reaches.links.some((sent) => BOP_PAGE_RULES.replaces(sent, reaches.at, doneAt, () => shows));
    expect({
      then: replaced ? "real link" : "unchanged",
      asksAtS: asksAt === null ? null : asksAt / 1000,
      stopsListeningAtS: BOP_PAGE_RULES.stopsListeningAt(doneAt) / 1000,
    }).toEqual({
      then,
      asksAtS,
      stopsListeningAtS,
    });
  },
);

type Comes =
  | "the bop"
  | "a refusal"
  | "a refusal that can be tried again"
  | "no answer"
  | "Back"
  | "Try again"
  | "a change to the box"
  | "a newer paste"
  | "a tap on the record";
type WaitCase = {
  starts: "paste" | "pick" | "share" | "Claimed link" | "Claimed link, Saved music app" | null;
  then: { atS: number; comes: Comes; to?: number }[];
  atS: number;
  is: Wait["is"];
  box: string | null;
  ink: "grey" | "full" | null;
  clearButton: boolean | null;
  pickedLabel: boolean | null;
  asksFor: string | null;
  note: "the reason" | "musicAppNotAnswering" | null;
  tryAgain: boolean;
  told: (Told | "boppinTakingAWhile" | "openingIn")[];
  turnsPerMinute: number | null;
};

// The cases name what the box holds and what a wait asks for, and those words are the texts here.
const REASON = "the reason";
eachCase(
  "the wait (the-wait.json)",
  theWait as Rule<WaitCase>,
  ({ starts, then, atS }) =>
    `${starts ?? "no wait"}${then.map(({ atS: at, comes, to }) => `, ${comes}${to === undefined ? "" : ` to wait ${to}`} at ${at} s`).join("")}, at ${atS} s`,
  ({ starts, then, atS, ...holds }) => {
    let wait = WAIT_RULES.atRest("");
    if (starts === "paste") wait = WAIT_RULES.start(wait, 0, "the paste", "the paste", null);
    if (starts === "pick")
      wait = WAIT_RULES.start(
        WAIT_RULES.atRest("the typed words"),
        0,
        "the typed words",
        "the pick",
        "the pick's cover",
      );
    let tapped = false;
    for (const { atS: at, comes, to } of then) {
      const now = at * 1000;
      wait = WAIT_RULES.clock(wait, now);
      const answeringWait = to ?? wait.wait;
      if (comes === "the bop") wait = WAIT_RULES.answer(wait, answeringWait, now, { bop: true });
      else if (comes === "a refusal" || comes === "a refusal that can be tried again")
        wait = WAIT_RULES.answer(wait, answeringWait, now, { refused: REASON, canRetry: comes !== "a refusal" });
      else if (comes === "no answer") wait = WAIT_RULES.answer(wait, answeringWait, now, { noAnswer: true });
      else if (comes === "Back") wait = WAIT_RULES.back(wait);
      else if (comes === "Try again") wait = WAIT_RULES.tryAgain(wait, now);
      else if (comes === "a change to the box") wait = WAIT_RULES.changed(wait, "the changed text");
      else if (comes === "a newer paste")
        wait = WAIT_RULES.start(wait, now, "the newer paste", "the newer paste", null);
      else tapped = !tapped;
    }
    wait = WAIT_RULES.clock(wait, atS * 1000);
    const shows = WAIT_RULES.shows(wait);
    const box = wait.box === "" ? "nothing" : wait.box;
    const says = shows.note?.says ?? null;
    expect({
      is: wait.is,
      box,
      ink: box === "nothing" ? null : shows.boxHeld ? "grey" : "full",
      clearButton: shows.clearButton,
      pickedLabel: shows.label === "the pick's cover",
      asksFor: shows.waiting ? wait.asksFor : null,
      note: says === null ? null : typeof says === "string" ? says : says.reason,
      tryAgain: shows.note?.tryAgain ?? false,
      told: wait.told,
      turnsPerMinute: TURNTABLE.turnsPerMinute({ waiting: shows.waiting, tapped, hovered: false }),
    }).toEqual(holds);
  },
);

eachCase(
  "the longest paste (longest-paste.json)",
  longestPaste as Rule<{
    via: "paste" | "typing" | "share" | "the Worker";
    text: string;
    paddedTo: number | null;
    then: string;
  }>,
  ({ via, text, paddedTo, then }) =>
    `${via} of ${quoted(text)}${paddedTo === null ? "" : ` padded to ${paddedTo}`} → ${then}`,
  ({ via, text, paddedTo, then }) => {
    const box = paddedTo === null ? text : text.padEnd(paddedTo, "x");
    const arrived: Arrived = via === "paste" ? "pasted" : "typed";
    const paused = SUGGESTION_RULES.paused(SUGGESTION_RULES.arrived(SUGGESTION_RULES.closed(""), box, arrived));
    const entered = SUGGESTION_RULES.enter(paused.suggestions, false);
    let outcome = "something shows";
    if (PASTE_BOX_RULES.onArrival(box, arrived) === "bop") outcome = "a wait";
    else if (paused.ask !== null) outcome = "Suggestions asked for";
    else if (SUGGESTION_RULES.shows(entered.suggestions) === "nothing" && entered.ask === null && !entered.picks)
      outcome = "nothing";
    expect(outcome).toBe(then);
  },
);

type SuggestionsStep = { comes: "typed" | "pasted"; text: string } | { comes: Exclude<string, "typed" | "pasted"> };

// A wait runs beside the Suggestions: a case's refusal and its note are the wait's, which a pick or a paste starts.
eachCase(
  "the Suggestions (suggestions.json)",
  suggestions as Rule<{
    then: SuggestionsStep[];
    shows: Holds;
    note: "the reason" | null;
    box: string;
    asked: string[];
  }>,
  ({ then, shows, note }) =>
    `${then.map((step) => ("text" in step ? `${step.comes} ${quoted(step.text)}` : step.comes)).join(", ")} → shows ${shows}${note === null ? "" : ", the note"}`,
  ({ then, ...holds }) => {
    let shown = SUGGESTION_RULES.closed("");
    let wait = WAIT_RULES.atRest("");
    const asked: string[] = [];
    const pick = (): void => {
      const picked = shown.holds === "songs" ? "the first song" : shown.rowsFor;
      if (picked === null) throw new Error("nothing to pick");
      shown = SUGGESTION_RULES.closed(shown.box);
      wait = WAIT_RULES.start(wait, 0, shown.box, picked, null);
    };
    for (const step of then) {
      if ("text" in step) {
        const arrived: Arrived = step.comes === "pasted" ? "pasted" : "typed";
        wait = WAIT_RULES.changed(wait, step.text);
        shown = SUGGESTION_RULES.arrived(shown, step.text, arrived);
        if (PASTE_BOX_RULES.onArrival(step.text, arrived) === "bop") {
          shown = SUGGESTION_RULES.closed(step.text);
          wait = WAIT_RULES.start(wait, 0, step.text, step.text, null);
        }
      } else if (step.comes === "the pause") {
        const paused = SUGGESTION_RULES.paused(shown);
        shown = paused.suggestions;
        if (paused.ask !== null) asked.push(paused.ask);
      } else if (step.comes === "songs" || step.comes === "no songs" || step.comes === "no answer") {
        shown = SUGGESTION_RULES.answered(shown, asked.at(-1) ?? "", step.comes);
      } else if (step.comes === "a pick") pick();
      else if (step.comes === "a refusal")
        wait = WAIT_RULES.answer(wait, wait.wait, 0, { refused: REASON, canRetry: false });
      else if (step.comes === "Enter") {
        const entered = SUGGESTION_RULES.enter(shown, WAIT_RULES.shows(wait).note !== null);
        shown = entered.suggestions;
        if (entered.ask !== null) asked.push(entered.ask);
        if (entered.picks) pick();
      } else if (step.comes === "Escape") shown = SUGGESTION_RULES.escape(shown);
      else if (step.comes === "the clear button") {
        shown = SUGGESTION_RULES.closed("");
        wait = WAIT_RULES.changed(wait, "");
      } else if (step.comes === "getting the focus") shown = SUGGESTION_RULES.focused(shown);
      else if (step.comes !== "losing the focus" && step.comes !== "most of the pause")
        throw new Error(`no step ${step.comes}`);
    }
    expect({
      shows: SUGGESTION_RULES.shows(shown),
      note: WAIT_RULES.shows(wait).note === null ? null : REASON,
      box: shown.box,
      asked,
    }).toEqual(holds);
  },
);

eachCase(
  "the covers (covers.json)",
  covers as Rule<{
    for: CoverFor;
    address: boolean;
    then: { atS: number; comes: "a failure" | "the cover" }[];
    atS: number;
    shows: Cover["shows"];
    tries: number;
  }>,
  ({ for: place, address, then, atS, shows, tries }) =>
    `${place}${address ? "" : " with no address"}${then.map(({ atS: at, comes }) => `, ${comes} at ${at} s`).join("")}, at ${atS} s → ${shows}, ${tries} tries`,
  ({ for: place, address, then, atS, shows, tries }) => {
    let cover = COVER_RULES.start(place, address);
    for (const { atS: at, comes } of then) {
      cover = COVER_RULES.clock(cover, at * 1000);
      cover = comes === "a failure" ? COVER_RULES.failed(cover, at * 1000) : COVER_RULES.loaded(cover);
    }
    cover = COVER_RULES.clock(cover, atS * 1000);
    expect({ shows: cover.shows, tries: cover.tries }).toEqual({ shows, tries });
  },
);

eachCase(
  "the song in one line (song-line.json)",
  songLine as Rule<{ title: string; artist: string; line: string }>,
  ({ title, artist, line }) => `${quoted(title)} by ${quoted(artist)} → ${quoted(line)}`,
  ({ title, artist, line }) => {
    expect(writeSongLine(title, artist)).toBe(line);
  },
);

/** A page as a browser asks for it, with the Saved music app's cookie it keeps. */
function visit(path: string, cookie: string | null): { request: Request; url: URL } {
  const request = new Request(`https://boppin.test${path}`, {
    headers: cookie === null ? {} : { Cookie: `saved-music-app=${cookie}` },
  });
  return { request, url: new URL(request.url) };
}

const BOP_WITH_NO_LINK: Bop = { recording: RECORDING, links: [] };

eachCase(
  "a Saved music app on the list (saved-music-app-listed.json)",
  savedMusicAppListed as Rule<{
    savedMusicApp: string | null;
    remembered: string[] | null;
    list: string[] | null;
    counts: string | null;
  }>,
  ({ savedMusicApp, remembered, list: read, counts }) =>
    `Saved music app ${savedMusicApp ?? "none"}, ${remembered === null ? "no list" : list(remembered)} remembered, ${read === null ? "no list" : list(read)} read → ${counts ?? "Ask each time"}`,
  ({ savedMusicApp, remembered, list: read, counts }) => {
    const settings = settingsDecision(visit(SETTINGS_PATH, savedMusicApp).request, null);
    // The list is the Catalog, so a case is boppin.de's only where its list stands for the Catalog.
    const catalog = settings.choices.map(({ musicApp }) => musicApp as string | null);
    expect(remembered).toBeNull();
    expect(catalog).toEqual(expect.arrayContaining(read ?? []));
    expect(read?.includes(savedMusicApp ?? "")).toBe(savedMusicApp !== null && catalog.includes(savedMusicApp));
    const { request, url } = visit(`/s/${RECORDING.id}`, savedMusicApp);
    const page = bopPageDecision(request, url, BOP_WITH_NO_LINK);
    if (page instanceof Response) throw new TypeError("not the bop page");
    expect({
      inSettings: settings.savedMusicApp,
      ticked: settings.choices.filter(({ saved }) => saved).map(({ musicApp }) => musicApp),
      onTheBopPage: page.savedMusicApp,
      autoOpens: page.autoOpen,
      asks: page.asks,
    }).toEqual({
      inSettings: counts,
      ticked: [counts],
      onTheBopPage: counts,
      autoOpens: counts,
      asks: counts === null,
    });
  },
);

type NextTimeStep =
  | { comes: "opened"; musicApp: string }
  | { comes: "back" | "Yes" | "Not now" | "leaving the Bop page" | "another Bop page" };

// Run through the Saved music app's cookie as a browser keeps it: each page reads it, and the question writes it.
eachCase(
  "the save offer (next-time.json)",
  nextTime as Rule<{
    savedMusicApp: string | null;
    asked: boolean;
    then: NextTimeStep[];
    asking: boolean;
    savedAfter: string | null;
  }>,
  ({ savedMusicApp, asked, then, asking, savedAfter }) =>
    `Saved music app ${savedMusicApp ?? "none"}${asked ? ", asked" : ""}${then.map((step) => `, ${step.comes}${"musicApp" in step ? ` ${step.musicApp}` : ""}`).join("")} → ${asking ? "asking" : "not asking"}, saved ${savedAfter ?? "none"}`,
  ({ savedMusicApp, asked, then, ...holds }) => {
    let cookie = savedMusicApp ?? (asked ? "asked" : null);
    const keep = (response: Response): void => {
      const set = /^saved-music-app=([^;]+)?/u.exec(response.headers.get("Set-Cookie") ?? "");
      if (set) cookie = set[1] ?? null;
    };
    const open = (): BopPageView => {
      const { request, url } = visit(`/s/${BOP_WITH_DEEZERS_REAL_LINK.recording.id}?show=1`, cookie);
      const decision = bopPageDecision(request, url, BOP_WITH_DEEZERS_REAL_LINK);
      if (decision instanceof Response) throw new TypeError("not the bop page");
      return decision;
    };
    // The page holds its question only where bopPageDecision says it asks, and Yes's link loads the page again.
    let page = open();
    let offer = SAVE_OFFER_RULES.start();
    for (const step of then) {
      if (step.comes === "opened") {
        if (!page.asks) continue;
        const opened = SAVE_OFFER_RULES.opened(offer, step.musicApp);
        offer = opened.offer;
        if (opened.writesAsked) {
          const { request, url } = visit(ASKED_PATH, cookie);
          keep(changeDecision(request, url));
        }
      } else if (step.comes === "Yes") {
        if (offer.offers === null) continue;
        const { request, url } = visit(page.saveUrl(offer.offers as Parameters<BopPageView["saveUrl"]>[0]), cookie);
        const decision = bopPageDecision(request, url, BOP_WITH_DEEZERS_REAL_LINK);
        if (decision instanceof Response) keep(decision);
        page = open();
        offer = SAVE_OFFER_RULES.start();
      } else if (step.comes === "Not now") offer = SAVE_OFFER_RULES.notNow(offer);
      else if (step.comes === "leaving the Bop page") offer = SAVE_OFFER_RULES.start();
      else if (step.comes === "another Bop page") {
        page = open();
        offer = SAVE_OFFER_RULES.start();
      } else throw new Error(`no step ${step.comes}`);
    }
    expect({ asking: offer.offers !== null, savedAfter: open().savedMusicApp }).toEqual(holds);
  },
);
