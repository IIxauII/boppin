import { NOT_KEPT } from "./cache-control";
import { ASKED, CHANGE_PATH } from "./endpoints";
import type { Reader } from "./reader";
import { redirect } from "./redirect";
import { clearedCookie, savedCookie } from "./saved-cookie";
import { countryOrder, isMusicAppId, type MusicAppId } from "@boppin/catalog";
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

export type Notice =
  | { readonly kind: "saved"; readonly musicApp: MusicAppId; readonly undoUrl: string }
  | { readonly kind: "opens-here"; readonly musicApp: MusicAppId }
  | { readonly kind: "stopped"; readonly musicApp: MusicAppId };

export interface BopPageView {
  readonly savedMusicApp: MusicAppId | null;
  readonly notice: Notice | null;
  readonly stopUrl: string | null;
  readonly autoOpen: MusicAppId | null;
  readonly maker: { readonly address: string } | null;
  readonly asks: boolean;
  readonly saveUrl: (musicApp: MusicAppId) => string;
}

export interface SettingsView {
  readonly savedMusicApp: MusicAppId | null;
  readonly choices: ReadonlyArray<{
    readonly musicApp: MusicAppId | null;
    readonly url: string;
    readonly saved: boolean;
  }>;
}

function musicAppParam(url: URL, name: typeof MUSIC_APP_PARAM | "saved" | "stopped"): MusicAppId | null {
  const value = url.searchParams.get(name);
  return value !== null && isMusicAppId(value) ? value : null;
}

function musicAppToSave(url: URL, reader: Reader): MusicAppId | null {
  return reader.previewBot ? null : musicAppParam(url, MUSIC_APP_PARAM);
}

export const SETTINGS_PATH = "/settings";

export function arrivalUrl(shareId: string): string {
  return `${bopPagePath(shareId)}?${MADE}=1`;
}

export function shownUrl(shareId: string): string {
  return `${bopPagePath(shareId)}?${SHOW}=1`;
}

function stopUrl(shareId: string): string {
  return `${CHANGE_PATH}?id=${shareId}`;
}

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

export function bopPageDecision(reader: Reader, url: URL, bop: Bop): Response | BopPageView {
  const id = bop.recording.id;

  const chosen = musicAppToSave(url, reader);
  if (chosen !== null) return redirect(`${shownUrl(id)}&saved=${chosen}`, 302, { "Set-Cookie": savedCookie(chosen) });

  const made = hasBrowserMeaning(url.searchParams, MADE);
  // The apps' claims leave `?show=` and `?music-app=` to the browser, so such an address must not Auto-open here.
  const held =
    reader.previewBot ||
    hasBrowserMeaning(url.searchParams, SHOW) ||
    hasBrowserMeaning(url.searchParams, MUSIC_APP_PARAM);
  const autoOpenReader = { savedMusicApp: held ? null : reader.savedMusicApp, maker: made };
  const link = autoOpenLink(bop, autoOpenReader);
  if (link !== null) return redirect(link.url, 302);
  const autoOpen = made ? null : autoOpenReader.savedMusicApp;

  const savedMusicApp = reader.previewBot ? null : reader.savedMusicApp;
  return {
    savedMusicApp,
    notice: bopPageNotice(url, bop, savedMusicApp),
    stopUrl: savedMusicApp === null ? null : stopUrl(id),
    autoOpen,
    maker: made && !reader.previewBot ? { address: bopPagePath(id) } : null,
    asks: !reader.previewBot && !reader.asked,
    saveUrl: (musicApp) => `${bopPagePath(id)}?${MUSIC_APP_PARAM}=${musicApp}`,
  };
}

function bopPageNotice(url: URL, bop: Bop, savedMusicApp: MusicAppId | null): BopPageView["notice"] {
  const stopped = musicAppParam(url, "stopped");
  if (stopped !== null) return { kind: "stopped", musicApp: stopped };
  if (savedMusicApp === null) return null;
  if (musicAppParam(url, "saved") === savedMusicApp)
    return { kind: "saved", musicApp: savedMusicApp, undoUrl: stopUrl(bop.recording.id) };
  // Not a Maker even when one reads it now: it says what a Receiver's next visit does.
  return autoOpenLink(bop, { savedMusicApp, maker: false }) === null
    ? null
    : { kind: "opens-here", musicApp: savedMusicApp };
}

export function changeDecision(reader: Reader, url: URL): Response {
  if (url.searchParams.has(ASKED)) {
    const headers: Record<string, string> =
      reader.asked || reader.previewBot ? {} : { "Set-Cookie": savedCookie(ASKED) };
    return new Response(null, { status: 204, headers: { ...headers, "Cache-Control": NOT_KEPT } });
  }
  if (url.searchParams.has(MUSIC_APP_PARAM)) {
    const chosen = musicAppToSave(url, reader);
    return chosen === null
      ? redirect(SETTINGS_PATH, 302)
      : redirect(SETTINGS_PATH, 302, { "Set-Cookie": savedCookie(chosen) });
  }
  const id = url.searchParams.get("id");
  const query = reader.savedMusicApp === null ? "" : `?stopped=${reader.savedMusicApp}`;
  const back = id !== null && SHARE_ID_PATTERN.test(id) ? `${bopPagePath(id)}${query}` : SETTINGS_PATH;
  return redirect(back, 302, { "Set-Cookie": clearedCookie() });
}

/** The saved music app keeps its place in the order, as in the boppin apps' picker. */
export function settingsDecision({ savedMusicApp, country }: Reader): SettingsView {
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
