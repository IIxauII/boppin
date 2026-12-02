// The Saved music app and Auto-open rules (see GLOSSARY.md), the same for every music app. The only module that
// reads or writes the Saved music app cookie or builds a Saved music app URL: each route's decision returns the
// redirect itself or what the page should show, and the pages only word it.

import { isPreviewBot } from "./bots";
import { redirect } from "./redirect";
import { isMusicAppId, CATALOG, type MusicAppId } from "@boppin/catalog";
import { isRealMatch, SHARE_ID_PATTERN, type MusicAppLink, type Bop } from "@boppin/bop";
import { BOP_PAGE_RULES, type AutoOpenReader } from "./bop-page-rules";

const COOKIE = "saved-music-app";
const MUSIC_APP_PARAM = "music-app";
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

export type Notice =
  | { kind: "saved"; musicApp: MusicAppId; undoUrl: string }
  | { kind: "opens-here"; musicApp: MusicAppId }
  | { kind: "stopped"; musicApp: MusicAppId }
  | { kind: "switched"; musicApp: MusicAppId };

export interface BopPageView {
  savedMusicApp: MusicAppId | null;
  notice: Extract<Notice, { kind: "saved" | "opens-here" | "stopped" }> | null;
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

export type LandingShows = "paste-box" | "paste-failed";

export interface LandingView {
  savedMusicApp: MusicAppId | null;
  notice: Extract<Notice, { kind: "stopped" | "switched" }> | null;
  changeMenu: { switchTo: Array<{ musicApp: MusicAppId; url: string }>; askEachTimeUrl: string } | null;
}

export type QuietLandingView = LandingView & { notice: null };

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

function musicAppParam(url: URL, name: typeof MUSIC_APP_PARAM | "saved" | "stopped" | "switched"): MusicAppId | null {
  const value = url.searchParams.get(name);
  return value !== null && isMusicAppId(value) ? value : null;
}

function musicAppToSave(url: URL, who: Reader): MusicAppId | null {
  return who.bot ? null : musicAppParam(url, MUSIC_APP_PARAM);
}

const STOP_URL = "/change";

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

/** A browser with no Saved music app can't switch: a first music app is saved only from a bop page. */
export function changeDecision(request: Request, url: URL): Response {
  const who = reader(request);
  if (url.searchParams.has(MUSIC_APP_PARAM)) {
    const chosen = musicAppToSave(url, who);
    if (chosen === null || who.savedMusicApp === null) return redirect("/", 302);
    return redirect(`/?switched=${chosen}`, 302, { "Set-Cookie": savedCookie(chosen) });
  }
  const id = url.searchParams.get("id");
  const query = who.savedMusicApp === null ? "" : `?stopped=${who.savedMusicApp}`;
  const back = id !== null && SHARE_ID_PATTERN.test(id) ? `${bopPagePath(id)}${query}` : `/${query}`;
  return redirect(back, 302, { "Set-Cookie": clearedCookie() });
}

/** Only the bare paste box shows the notice after stopping or switching, even with `?stopped=` or `?switched=` in the address. */
export function landingDecision(request: Request, url: URL, shows: "paste-box"): LandingView;
export function landingDecision(request: Request, url: URL, shows: Exclude<LandingShows, "paste-box">): QuietLandingView;
export function landingDecision(request: Request, url: URL, shows: LandingShows): LandingView {
  const { savedMusicApp } = reader(request);
  const notice = shows === "paste-box" ? landingNotice(url, savedMusicApp) : null;
  const changeMenu =
    savedMusicApp === null
      ? null
      : {
          switchTo: CATALOG.map(({ id }) => id)
            .filter((musicApp) => musicApp !== savedMusicApp)
            .map((musicApp) => ({ musicApp, url: `/change?${MUSIC_APP_PARAM}=${musicApp}` })),
          askEachTimeUrl: STOP_URL,
        };
  return { savedMusicApp, notice, changeMenu };
}

function landingNotice(url: URL, savedMusicApp: MusicAppId | null): LandingView["notice"] {
  const stopped = musicAppParam(url, "stopped");
  if (stopped !== null) return { kind: "stopped", musicApp: stopped };
  // `?switched=` confirms only the music app the browser actually has saved.
  const switched = musicAppParam(url, "switched");
  return switched !== null && switched === savedMusicApp ? { kind: "switched", musicApp: switched } : null;
}
