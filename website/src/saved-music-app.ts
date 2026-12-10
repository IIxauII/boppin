// The Saved music app and Auto-open rules (see GLOSSARY.md), the same for every music app. The only module that
// reads or writes the Saved music app cookie or builds a Saved music app URL: each route's decision returns the
// redirect itself or what the page should show, and the pages only word it.

import { isPreviewBot } from "./bots";
import { redirect } from "./redirect";
import { countryOrder, isMusicAppId, type Country, type MusicAppId } from "@boppin/catalog";
import { isRealMatch, SHARE_ID_PATTERN, type MusicAppLink, type Bop } from "@boppin/bop";
import { BOP_PAGE_RULES, type AutoOpenReader } from "./bop-page-rules";

const COOKIE = "saved-music-app";
const MUSIC_APP_PARAM = "music-app";
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

export type Notice =
  | { kind: "saved"; musicApp: MusicAppId; undoUrl: string }
  | { kind: "opens-here"; musicApp: MusicAppId }
  | { kind: "stopped"; musicApp: MusicAppId };

export interface BopPageView {
  savedMusicApp: MusicAppId | null;
  notice: Notice | null;
  stopUrl: string | null;
  /**
   * The Saved music app the page Auto-opens by script if its real link arrives while a look runs, within
   * about 10 s of the page loading. Null when the page must not Auto-open.
   */
  autoOpen: MusicAppId | null;
  /** Set only for the Maker: the page fills Copy, and its script puts `address` in the address bar. */
  maker: { address: string } | null;
  saveUrl(musicApp: MusicAppId): string;
}

export interface SettingsView {
  savedMusicApp: MusicAppId | null;
  /** `musicApp` is null for Ask each time. */
  choices: Array<{ musicApp: MusicAppId | null; url: string; saved: boolean }>;
}

interface Reader {
  savedMusicApp: MusicAppId | null;
  bot: boolean;
}

function reader(request: Request): Reader {
  return { savedMusicApp: readCookie(request), bot: isPreviewBot(request.headers.get("User-Agent")) };
}

function readCookie(request: Request): MusicAppId | null {
  const header = request.headers.get("Cookie");
  if (header === null) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== COOKIE) continue;
    const value = part.slice(eq + 1).trim();
    return isMusicAppId(value) ? value : null;
  }
  return null;
}

function savedCookie(musicApp: MusicAppId): string {
  return `${COOKIE}=${musicApp}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; Secure; HttpOnly; SameSite=Lax`;
}

function clearedCookie(): string {
  return `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`;
}

function musicAppParam(url: URL, name: typeof MUSIC_APP_PARAM | "saved" | "stopped"): MusicAppId | null {
  const value = url.searchParams.get(name);
  return value !== null && isMusicAppId(value) ? value : null;
}

function musicAppToSave(url: URL, who: Reader): MusicAppId | null {
  return who.bot ? null : musicAppParam(url, MUSIC_APP_PARAM);
}

const STOP_URL = "/change";
export const SETTINGS_PATH = "/settings";

/** Marks the Maker's arrival. It holds back Auto-open, as `show` does, and changes nothing else. */
const MADE = "made";

function bopPagePath(shareId: string): string {
  return `/s/${shareId}`;
}

/** Where a paste lands, for the Maker. */
export function arrivalUrl(shareId: string): string {
  return `${bopPagePath(shareId)}?${MADE}=1`;
}

/** The bop page, shown without Auto-opening. */
export function shownUrl(shareId: string): string {
  return `${bopPagePath(shareId)}?show=1`;
}

function stopUrl(shareId: string): string {
  return `${STOP_URL}?id=${shareId}`;
}

/** The stored link the bop page Auto-opens as it is asked for, if any. */
function autoOpenLink(bop: Bop, autoOpenReader: AutoOpenReader): MusicAppLink | null {
  const link = bop.links.find((candidate) => candidate.musicApp === autoOpenReader.savedMusicApp);
  return link !== undefined && BOP_PAGE_RULES.autoOpens(autoOpenReader, { musicApp: link.musicApp, real: isRealMatch(link.match) }, 0) ? link : null;
}

export function bopPageDecision(request: Request, url: URL, bop: Bop): Response | BopPageView {
  const id = bop.recording.id;
  const who = reader(request);

  const chosen = musicAppToSave(url, who);
  if (chosen !== null) return redirect(`${shownUrl(id)}&saved=${chosen}`, 302, { "Set-Cookie": savedCookie(chosen) });

  const made = url.searchParams.has(MADE);
  // A Preview bot and `?show=` hold Auto-open back on boppin.de only; the rest is the rule the apps share.
  const held = who.bot || url.searchParams.has("show");
  const autoOpenReader = { savedMusicApp: held ? null : who.savedMusicApp, maker: made };
  const link = autoOpenLink(bop, autoOpenReader);
  if (link !== null) return redirect(link.url, 302);
  const autoOpen = made ? null : autoOpenReader.savedMusicApp;

  // A Preview bot sees the page as if nothing were saved.
  const savedMusicApp = who.bot ? null : who.savedMusicApp;
  return {
    savedMusicApp,
    notice: bopPageNotice(url, bop, savedMusicApp),
    stopUrl: savedMusicApp === null ? null : stopUrl(id),
    autoOpen,
    maker: made && !who.bot ? { address: bopPagePath(id) } : null,
    saveUrl: (musicApp) => `${bopPagePath(id)}?${MUSIC_APP_PARAM}=${musicApp}`,
  };
}

function bopPageNotice(url: URL, bop: Bop, savedMusicApp: MusicAppId | null): BopPageView["notice"] {
  const stopped = musicAppParam(url, "stopped");
  if (stopped !== null) return { kind: "stopped", musicApp: stopped };
  if (savedMusicApp === null) return null;
  // `?saved=` confirms only the music app the browser actually has saved.
  if (musicAppParam(url, "saved") === savedMusicApp) return { kind: "saved", musicApp: savedMusicApp, undoUrl: stopUrl(bop.recording.id) };
  // Says what a Receiver's next visit does, whoever reads it now.
  return autoOpenLink(bop, { savedMusicApp, maker: false }) === null ? null : { kind: "opens-here", musicApp: savedMusicApp };
}

/**
 * A pick on the Settings page, or a bop page's Stop auto-opening (`?id=`). Settings confirms a pick by
 * the row that names it, so it gets no notice; the bop page says what stopped.
 */
export function changeDecision(request: Request, url: URL): Response {
  const who = reader(request);
  if (url.searchParams.has(MUSIC_APP_PARAM)) {
    const chosen = musicAppToSave(url, who);
    return chosen === null ? redirect(SETTINGS_PATH, 302) : redirect(SETTINGS_PATH, 302, { "Set-Cookie": savedCookie(chosen) });
  }
  const id = url.searchParams.get("id");
  const query = who.savedMusicApp === null ? "" : `?stopped=${who.savedMusicApp}`;
  const back = id !== null && SHARE_ID_PATTERN.test(id) ? `${bopPagePath(id)}${query}` : SETTINGS_PATH;
  return redirect(back, 302, { "Set-Cookie": clearedCookie() });
}

/**
 * What the Settings page lists under "Open links in": Ask each time, then every music app in the Worker's order for
 * the reader's country, the saved one ticked where it falls. Ask each time is ticked when nothing is saved.
 */
export function settingsDecision(request: Request, country: Country | null): SettingsView {
  const { savedMusicApp } = reader(request);
  const choices = [
    { musicApp: null, url: STOP_URL, saved: savedMusicApp === null },
    ...countryOrder(country).map((musicApp) => ({ musicApp, url: `${STOP_URL}?${MUSIC_APP_PARAM}=${musicApp}`, saved: musicApp === savedMusicApp })),
  ];
  return { savedMusicApp, choices };
}
