import { expect } from "vitest";
import nextTime from "@boppin/catalog/cases/next-time.json";
import savedMusicAppFirst from "@boppin/catalog/cases/saved-music-app-first.json";
import savedMusicAppListed from "@boppin/catalog/cases/saved-music-app-listed.json";
import { isMusicAppId } from "@boppin/catalog";
import type { Bop } from "@boppin/bop";
import { marksOnMoreApps } from "../../src/rules/more-apps";
import {
  bopPageDecision,
  changeDecision,
  settingsDecision,
  SETTINGS_PATH,
  type BopPageView,
} from "../../src/rules/saved-music-app";
import { ASKED_PATH } from "../../src/rules/endpoints";
import type { Reader } from "../../src/rules/reader";
import { SAVE_OFFER_RULES } from "../../src/rules/save-offer-rules";
import { RECORDING, BOP_WITH_DEEZERS_REAL_LINK, shownPage } from "../bops";
import { ORIGIN, readerOf, savedIn } from "../requests";
import { eachCase, ruleFile } from "./rule-case";

const list = (ids: readonly string[]): string => `[${ids.join(", ")}]`;

eachCase(
  "the marks on More apps (saved-music-app-first.json)",
  ruleFile(savedMusicAppFirst),
  ({ moreApps, marks }) => `More apps ${list(moreApps)} → the marks ${list(marks)}`,
  ({ moreApps, marks }) => {
    expect(marksOnMoreApps(moreApps)).toEqual(marks);
  },
);

function visit(path: string, saved: string | null): { reader: Reader; url: URL } {
  return {
    reader: readerOf(savedIn(saved === null ? null : `saved-music-app=${saved}`)),
    url: new URL(path, ORIGIN),
  };
}

const BOP_WITH_NO_LINK: Bop = { recording: RECORDING, links: [] };

eachCase(
  "a Saved music app on the list (saved-music-app-listed.json)",
  ruleFile(savedMusicAppListed),
  ({ savedMusicApp, remembered, list: read, counts }) =>
    `Saved music app ${savedMusicApp ?? "none"}, ${remembered === null ? "no list" : list(remembered)} remembered, ${read === null ? "no list" : list(read)} read → ${counts ?? "Ask each time"}`,
  ({ savedMusicApp, remembered, list: read, counts }) => {
    const settings = settingsDecision(visit(SETTINGS_PATH, savedMusicApp).reader);
    // boppin.de's list is always the Catalog, so a case is its own only where the case's list stands for the Catalog.
    const catalog = settings.choices.map(({ musicApp }) => musicApp as string | null);
    expect(remembered).toBeNull();
    expect(catalog).toEqual(expect.arrayContaining([...(read ?? [])]));
    expect(read?.includes(savedMusicApp ?? "")).toBe(savedMusicApp !== null && catalog.includes(savedMusicApp));
    const { reader, url } = visit(`/s/${RECORDING.id}`, savedMusicApp);
    const page = shownPage(bopPageDecision(reader, url, BOP_WITH_NO_LINK));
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

eachCase(
  "the save offer (next-time.json)",
  ruleFile(nextTime),
  ({ savedMusicApp, asked, then, asking, savedAfter }) =>
    `Saved music app ${savedMusicApp ?? "none"}${asked ? ", asked" : ""}${then.map((step) => `, ${step.comes}${step.musicApp === undefined ? "" : ` ${step.musicApp}`}`).join("")} → ${asking ? "asking" : "not asking"}, saved ${savedAfter ?? "none"}`,
  ({ savedMusicApp, asked, then, ...holds }) => {
    let cookie = savedMusicApp ?? (asked ? "asked" : null);
    const keep = (setCookie: string | null | undefined): void => {
      const set = /^saved-music-app=([^;]+)?/u.exec(setCookie ?? "");
      if (set) cookie = set[1] ?? null;
    };
    const open = (): BopPageView => {
      const { reader, url } = visit(`/s/${BOP_WITH_DEEZERS_REAL_LINK.recording.id}?show=1`, cookie);
      return shownPage(bopPageDecision(reader, url, BOP_WITH_DEEZERS_REAL_LINK));
    };
    let page = open();
    let offer = SAVE_OFFER_RULES.start();
    for (const step of then) {
      if (step.musicApp !== undefined) {
        if (!page.asks) continue;
        const opened = SAVE_OFFER_RULES.opened(offer, step.musicApp);
        offer = opened.offer;
        if (opened.writesAsked) {
          const { reader, url } = visit(ASKED_PATH, cookie);
          keep(changeDecision(reader, url).headers.get("Set-Cookie"));
        }
      } else if (step.comes === "Yes") {
        if (offer.offers === null || !isMusicAppId(offer.offers)) continue;
        const { reader, url } = visit(page.saveUrl(offer.offers), cookie);
        const decision = bopPageDecision(reader, url, BOP_WITH_DEEZERS_REAL_LINK);
        if ("redirect" in decision) keep(decision.cookie);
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
