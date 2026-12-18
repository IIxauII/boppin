import { expect } from "vitest";
import nextTime from "@boppin/catalog/cases/next-time.json";
import savedMusicAppFirst from "@boppin/catalog/cases/saved-music-app-first.json";
import savedMusicAppListed from "@boppin/catalog/cases/saved-music-app-listed.json";
import type { Bop } from "@boppin/bop";
import { musicAppsToShow } from "../../src/music-app-order";
import {
  ASKED_PATH,
  bopPageDecision,
  changeDecision,
  settingsDecision,
  SETTINGS_PATH,
  type BopPageView,
} from "../../src/saved-music-app";
import { SAVE_OFFER_RULES } from "../../src/save-offer-rules";
import { RECORDING, BOP_WITH_DEEZERS_REAL_LINK } from "../bops";
import { eachCase, type Rule } from "./rule-case";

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
