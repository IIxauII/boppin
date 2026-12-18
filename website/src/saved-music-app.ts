// The Saved music app and Auto-open rules (see GLOSSARY.md), the same for every music app. The only module that
// reads or writes the Saved music app cookie or builds a Saved music app URL: each route's decision returns the
// redirect itself or what the page should show, and the pages only word it.

import { isPreviewBot } from "./bots";
import { redirect } from "./redirect";
import { countryOrder, isMusicAppId, type Country, type MusicAppId } from "@boppin/catalog";
import {
  bopPagePath,
  type BROWSER_MEANING,
  isRealMatch,
  MADE,
  MUSIC_APP_PARAM,
  SHARE_ID_PATTERN,
  SHOW,
  type MusicAppLink,
  type Bop,
} from "@boppin/bop";
import { BOP_PAGE_RULES, type AutoOpenReader } from "./bop-page-rules";

const COOKIE = "saved-music-app";
/**
 * The cookie's value once the bop page asked its question with nothing saved (../libs/catalog/cases/next-time.json):
 * no second cookie, so boppin.de keeps one. Ask each time and Stop auto-opening still remove the cookie, as the privacy
 * page promises, so the question may come once more after them.
 */
const ASKED = "asked";
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

export type Notice =
  | { readonly kind: "saved"; readonly musicApp: MusicAppId; readonly undoUrl: string }
  | { readonly kind: "opens-here"; readonly musicApp: MusicAppId }
  | { readonly kind: "stopped"; readonly musicApp: MusicAppId };

export interface BopPageView {
  readonly savedMusicApp: MusicAppId | null;
  readonly notice: Notice | null;
  readonly stopUrl: string | null;
  /**
   * The Saved music app the page Auto-opens by script if its real link arrives while a look runs, within
   * about 10 s of the page loading. Null when the page must not Auto-open.
   */
  readonly autoOpen: MusicAppId | null;
  /** Set only for the Maker: the page fills Copy, and its script puts `address` in the address bar. */
  readonly maker: { readonly address: string } | null;
  /** The page asks its question, to save the music app opened from it: once, and never while one is saved. */
  readonly asks: boolean;
  readonly saveUrl: (musicApp: MusicAppId) => string;
}

export interface SettingsView {
  readonly savedMusicApp: MusicAppId | null;
  /** `musicApp` is null for Ask each time. */
  readonly choices: ReadonlyArray<{
    readonly musicApp: MusicAppId | null;
    readonly url: string;
    readonly saved: boolean;
  }>;
}

interface Reader {
  readonly savedMusicApp: MusicAppId | null;
  /** Asked, or a music app saved, which needs no asking. */
  readonly asked: boolean;
  readonly bot: boolean;
}

function reader(request: Request): Reader {
  const value = readCookie(request);
  const savedMusicApp = value !== null && isMusicAppId(value) ? value : null;
  return {
    savedMusicApp,
    asked: savedMusicApp !== null || value === ASKED,
    bot: isPreviewBot(request.headers.get("User-Agent")),
  };
}

function readCookie(request: Request): string | null {
  const header = request.headers.get("Cookie");
  if (header === null) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== COOKIE) continue;
    return part.slice(eq + 1).trim();
  }
  return null;
}

function savedCookie(value: MusicAppId | typeof ASKED): string {
  return `${COOKIE}=${value}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; Secure; HttpOnly; SameSite=Lax`;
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

const CHANGE_PATH = "/change";
export const SETTINGS_PATH = "/settings";
/** The bop page's script asks this as its question shows. */
export const ASKED_PATH = `${CHANGE_PATH}?${ASKED}=1`;

/** Where a paste lands, for the Maker. */
export function arrivalUrl(shareId: string): string {
  return `${bopPagePath(shareId)}?${MADE}=1`;
}

/** The bop page, shown without Auto-opening. */
export function shownUrl(shareId: string): string {
  return `${bopPagePath(shareId)}?${SHOW}=1`;
}

function stopUrl(shareId: string): string {
  return `${CHANGE_PATH}?id=${shareId}`;
}

/** The stored link the bop page Auto-opens as it is asked for, if any. */
function autoOpenLink(bop: Bop, autoOpenReader: AutoOpenReader): MusicAppLink | null {
  const link = bop.links.find((candidate) => candidate.musicApp === autoOpenReader.savedMusicApp);
  return link !== undefined &&
    BOP_PAGE_RULES.autoOpens(autoOpenReader, { musicApp: link.musicApp, real: isRealMatch(link.match) }, 0)
    ? link
    : null;
}

/** Apple's claim can't leave out an item whose value is empty without leaving out every address, so no build reads one. */
function hasBrowserMeaning(query: URLSearchParams, name: (typeof BROWSER_MEANING)[number]): boolean {
  return query.getAll(name).some((value) => value !== "");
}

export function bopPageDecision(request: Request, url: URL, bop: Bop): Response | BopPageView {
  const id = bop.recording.id;
  const who = reader(request);

  const chosen = musicAppToSave(url, who);
  if (chosen !== null) return redirect(`${shownUrl(id)}&saved=${chosen}`, 302, { "Set-Cookie": savedCookie(chosen) });

  const made = hasBrowserMeaning(url.searchParams, MADE);
  // A Preview bot holds Auto-open back on boppin.de only. An address the claims leave to the browser never
  // Auto-opens, as in the boppin apps (../libs/bop/cases/boppin-link-addresses.json): here that is `?show=`, or
  // `?music-app=` naming no music app to save.
  const held =
    who.bot || hasBrowserMeaning(url.searchParams, SHOW) || hasBrowserMeaning(url.searchParams, MUSIC_APP_PARAM);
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
    asks: !who.bot && !who.asked,
    saveUrl: (musicApp) => `${bopPagePath(id)}?${MUSIC_APP_PARAM}=${musicApp}`,
  };
}

function bopPageNotice(url: URL, bop: Bop, savedMusicApp: MusicAppId | null): BopPageView["notice"] {
  const stopped = musicAppParam(url, "stopped");
  if (stopped !== null) return { kind: "stopped", musicApp: stopped };
  if (savedMusicApp === null) return null;
  // `?saved=` confirms only the music app the browser actually has saved.
  if (musicAppParam(url, "saved") === savedMusicApp)
    return { kind: "saved", musicApp: savedMusicApp, undoUrl: stopUrl(bop.recording.id) };
  // Says what a Receiver's next visit does, whoever reads it now.
  return autoOpenLink(bop, { savedMusicApp, maker: false }) === null
    ? null
    : { kind: "opens-here", musicApp: savedMusicApp };
}

/**
 * A pick on the Settings page, or a bop page's Stop auto-opening (`?id=`). Settings confirms a pick by
 * the row that names it, so it gets no notice; the bop page says what stopped.
 */
export function changeDecision(request: Request, url: URL): Response {
  const who = reader(request);
  if (url.searchParams.has(ASKED)) {
    const headers: Record<string, string> = who.asked || who.bot ? {} : { "Set-Cookie": savedCookie(ASKED) };
    return new Response(null, { status: 204, headers: { ...headers, "Cache-Control": "private, no-store" } });
  }
  if (url.searchParams.has(MUSIC_APP_PARAM)) {
    const chosen = musicAppToSave(url, who);
    return chosen === null
      ? redirect(SETTINGS_PATH, 302)
      : redirect(SETTINGS_PATH, 302, { "Set-Cookie": savedCookie(chosen) });
  }
  const id = url.searchParams.get("id");
  const query = who.savedMusicApp === null ? "" : `?stopped=${who.savedMusicApp}`;
  const back = id !== null && SHARE_ID_PATTERN.test(id) ? `${bopPagePath(id)}${query}` : SETTINGS_PATH;
  return redirect(back, 302, { "Set-Cookie": clearedCookie() });
}

/** The saved music app keeps its place in the order, as in the boppin apps' picker, and nothing saved ticks Ask each time. */
export function settingsDecision(request: Request, country: Country | null): SettingsView {
  const { savedMusicApp } = reader(request);
  const choices = [
    { musicApp: null, url: CHANGE_PATH, saved: savedMusicApp === null },
    ...countryOrder(country).map((musicApp) => ({
      musicApp,
      url: `${CHANGE_PATH}?${MUSIC_APP_PARAM}=${musicApp}`,
      saved: musicApp === savedMusicApp,
    })),
  ];
  return { savedMusicApp, choices };
}
