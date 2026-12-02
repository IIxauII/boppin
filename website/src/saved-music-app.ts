// The Saved music app and Auto-open rules (see GLOSSARY.md), the same for every App. The only module that
// reads or writes the Saved music app cookie or builds a Saved music app URL: each route's decision returns the
// redirect itself or what the page should show, and the pages only word it.

import { isPreviewBot } from "./bots";
import { redirect } from "./redirect";
import { isAppId, CATALOG, type AppId } from "@boppin/catalog";
import { isRealMatch, SHARE_ID_PATTERN, type AppLink, type Bop } from "@boppin/bop";

const COOKIE = "saved-music-app";
const MUSIC_APP_PARAM = "music-app";
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

export type Notice =
  | { kind: "saved"; app: AppId; undoUrl: string }
  | { kind: "opens-here"; app: AppId }
  | { kind: "stopped"; app: AppId }
  | { kind: "switched"; app: AppId };

export interface BopPageView {
  current: AppId | null;
  notice: Extract<Notice, { kind: "saved" | "opens-here" | "stopped" }> | null;
  stopUrl: string | null;
  /**
   * The Saved music app the page Auto-opens by script if its real link arrives while a look runs, within
   * about 10 s of the page loading. Null when the page must not Auto-open.
   */
  autoOpen: AppId | null;
  /** Set only for the Maker: the page fills Copy, and its script puts `address` in the address bar. */
  maker: { address: string } | null;
  saveUrl(app: AppId): string;
}

export type LandingShows = "paste-box" | "paste-failed";

export interface LandingView {
  current: AppId | null;
  notice: Extract<Notice, { kind: "stopped" | "switched" }> | null;
  changeMenu: { switchTo: Array<{ app: AppId; url: string }>; askEachTimeUrl: string } | null;
}

export type QuietLandingView = LandingView & { notice: null };

interface Visitor {
  saved: AppId | null;
  bot: boolean;
}

function visitor(request: Request): Visitor {
  return { saved: readCookie(request), bot: isPreviewBot(request.headers.get("User-Agent")) };
}

function readCookie(request: Request): AppId | null {
  const header = request.headers.get("Cookie");
  if (header === null) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== COOKIE) continue;
    const value = part.slice(eq + 1).trim();
    return isAppId(value) ? value : null;
  }
  return null;
}

function savedCookie(app: AppId): string {
  return `${COOKIE}=${app}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; Secure; HttpOnly; SameSite=Lax`;
}

function clearedCookie(): string {
  return `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`;
}

function appParam(url: URL, name: typeof MUSIC_APP_PARAM | "saved" | "stopped" | "switched"): AppId | null {
  const value = url.searchParams.get(name);
  return value !== null && isAppId(value) ? value : null;
}

function appToSave(url: URL, who: Visitor): AppId | null {
  return who.bot ? null : appParam(url, MUSIC_APP_PARAM);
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

/** Only a real track link is worth Auto-opening: a search link or no link shows the bop page. */
function autoOpenLink(bop: Bop, app: AppId): AppLink | null {
  const link = bop.links.find((candidate) => candidate.musicApp === app);
  return link !== undefined && isRealMatch(link.match) ? link : null;
}

export function bopPageDecision(request: Request, url: URL, bop: Bop): Response | BopPageView {
  const id = bop.recording.id;
  const who = visitor(request);

  const chosen = appToSave(url, who);
  if (chosen !== null) return redirect(`${shownUrl(id)}&saved=${chosen}`, 302, { "Set-Cookie": savedCookie(chosen) });

  const made = url.searchParams.has(MADE);
  const autoOpen = who.bot || made || url.searchParams.has("show") ? null : who.saved;
  if (autoOpen !== null) {
    const link = autoOpenLink(bop, autoOpen);
    if (link !== null) return redirect(link.url, 302);
  }

  // A Preview bot sees the page as if nothing were saved.
  const current = who.bot ? null : who.saved;
  return {
    current,
    notice: bopPageNotice(url, bop, current),
    stopUrl: current === null ? null : stopUrl(id),
    autoOpen,
    maker: made && !who.bot ? { address: bopPagePath(id) } : null,
    saveUrl: (app) => `${bopPagePath(id)}?${MUSIC_APP_PARAM}=${app}`,
  };
}

function bopPageNotice(url: URL, bop: Bop, current: AppId | null): BopPageView["notice"] {
  const stopped = appParam(url, "stopped");
  if (stopped !== null) return { kind: "stopped", app: stopped };
  if (current === null) return null;
  // `?saved=` confirms only the App the browser actually has saved.
  if (appParam(url, "saved") === current) return { kind: "saved", app: current, undoUrl: stopUrl(bop.recording.id) };
  return autoOpenLink(bop, current) === null ? null : { kind: "opens-here", app: current };
}

/** A browser with no Saved music app can't switch: a first App is saved only from a bop page. */
export function changeDecision(request: Request, url: URL): Response {
  const who = visitor(request);
  if (url.searchParams.has(MUSIC_APP_PARAM)) {
    const chosen = appToSave(url, who);
    if (chosen === null || who.saved === null) return redirect("/", 302);
    return redirect(`/?switched=${chosen}`, 302, { "Set-Cookie": savedCookie(chosen) });
  }
  const id = url.searchParams.get("id");
  const query = who.saved === null ? "" : `?stopped=${who.saved}`;
  const back = id !== null && SHARE_ID_PATTERN.test(id) ? `${bopPagePath(id)}${query}` : `/${query}`;
  return redirect(back, 302, { "Set-Cookie": clearedCookie() });
}

/** Only the bare paste box shows the notice after stopping or switching, even with `?stopped=` or `?switched=` in the address. */
export function landingDecision(request: Request, url: URL, shows: "paste-box"): LandingView;
export function landingDecision(request: Request, url: URL, shows: Exclude<LandingShows, "paste-box">): QuietLandingView;
export function landingDecision(request: Request, url: URL, shows: LandingShows): LandingView {
  const { saved } = visitor(request);
  const notice = shows === "paste-box" ? landingNotice(url, saved) : null;
  const changeMenu =
    saved === null
      ? null
      : {
          switchTo: CATALOG.map(({ id }) => id)
            .filter((app) => app !== saved)
            .map((app) => ({ app, url: `/change?${MUSIC_APP_PARAM}=${app}` })),
          askEachTimeUrl: STOP_URL,
        };
  return { current: saved, notice, changeMenu };
}

function landingNotice(url: URL, saved: AppId | null): LandingView["notice"] {
  const stopped = appParam(url, "stopped");
  if (stopped !== null) return { kind: "stopped", app: stopped };
  // `?switched=` confirms only the App the browser actually has saved.
  const switched = appParam(url, "switched");
  return switched !== null && switched === saved ? { kind: "switched", app: switched } : null;
}
