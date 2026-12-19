import { expect } from "vitest";
import nextTime from "@boppin/catalog/cases/next-time.json";
import savedMusicAppFirst from "@boppin/catalog/cases/saved-music-app-first.json";
import savedMusicAppListed from "@boppin/catalog/cases/saved-music-app-listed.json";
import { isMusicAppId } from "@boppin/catalog";
import type { Bop } from "@boppin/bop";
import { marksOnMoreApps, musicAppsToShow } from "../../src/music-app-order";
import {
  ASKED_PATH,
  bopPageDecision,
  changeDecision,
  settingsDecision,
  SETTINGS_PATH,
  type BopPageView,
} from "../../src/saved-music-app";
import { SAVE_OFFER_RULES } from "../../src/save-offer-rules";
import { RECORDING, BOP_WITH_DEEZERS_REAL_LINK, shownPage } from "../bops";
import { eachCase, ruleFile } from "./rule-case";

const list = (ids: readonly string[]): string => `[${ids.join(", ")}]`;

eachCase(
  "the Saved music app first (saved-music-app-first.json)",
  ruleFile(savedMusicAppFirst),
  ({ savedMusicApp, workerOrder, shown, shows, moreApps, marks }) =>
    `Saved music app ${savedMusicApp ?? "none"}, Worker order ${list(workerOrder)}, shown ${shown} → shows ${list(shows)}, More apps ${list(moreApps)} with the marks ${list(marks)}`,
  ({ savedMusicApp, workerOrder, shown, ...holds }) => {
    const order = musicAppsToShow(workerOrder, savedMusicApp, shown);
    expect({ ...order, marks: marksOnMoreApps(order.moreApps) }).toEqual(holds);
  },
);

function visit(path: string, cookie: string | null): { request: Request; url: URL } {
  const request = new Request(`https://boppin.test${path}`, {
    headers: cookie === null ? {} : { Cookie: `saved-music-app=${cookie}` },
  });
  return { request, url: new URL(request.url) };
}

const BOP_WITH_NO_LINK: Bop = { recording: RECORDING, links: [] };

eachCase(
  "a Saved music app on the list (saved-music-app-listed.json)",
  ruleFile(savedMusicAppListed),
  ({ savedMusicApp, remembered, list: read, counts }) =>
    `Saved music app ${savedMusicApp ?? "none"}, ${remembered === null ? "no list" : list(remembered)} remembered, ${read === null ? "no list" : list(read)} read → ${counts ?? "Ask each time"}`,
  ({ savedMusicApp, remembered, list: read, counts }) => {
    const settings = settingsDecision(visit(SETTINGS_PATH, savedMusicApp).request, null);
    // boppin.de's list is always the Catalog, so a case is its own only where the case's list stands for the Catalog.
    const catalog = settings.choices.map(({ musicApp }) => musicApp as string | null);
    expect(remembered).toBeNull();
    expect(catalog).toEqual(expect.arrayContaining([...(read ?? [])]));
    expect(read?.includes(savedMusicApp ?? "")).toBe(savedMusicApp !== null && catalog.includes(savedMusicApp));
    const { request, url } = visit(`/s/${RECORDING.id}`, savedMusicApp);
    const page = shownPage(bopPageDecision(request, url, BOP_WITH_NO_LINK));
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
    const keep = (response: Response): void => {
      const set = /^saved-music-app=([^;]+)?/u.exec(response.headers.get("Set-Cookie") ?? "");
      if (set) cookie = set[1] ?? null;
    };
    const open = (): BopPageView => {
      const { request, url } = visit(`/s/${BOP_WITH_DEEZERS_REAL_LINK.recording.id}?show=1`, cookie);
      return shownPage(bopPageDecision(request, url, BOP_WITH_DEEZERS_REAL_LINK));
    };
    let page = open();
    let offer = SAVE_OFFER_RULES.start();
    for (const step of then) {
      if (step.musicApp !== undefined) {
        if (!page.asks) continue;
        const opened = SAVE_OFFER_RULES.opened(offer, step.musicApp);
        offer = opened.offer;
        if (opened.writesAsked) {
          const { request, url } = visit(ASKED_PATH, cookie);
          keep(changeDecision(request, url));
        }
      } else if (step.comes === "Yes") {
        if (offer.offers === null || !isMusicAppId(offer.offers)) continue;
        const { request, url } = visit(page.saveUrl(offer.offers), cookie);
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
