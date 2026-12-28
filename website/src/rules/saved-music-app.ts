import { ASKED, CHANGE_PATH } from "./endpoints";
import type { Reader } from "./reader";
import { redirect, type Redirect, type WithoutPage } from "./redirect";
import { clearedCookie, savedCookie } from "./saved-cookie";
import { countryOrder, isMusicAppId, type MusicAppId } from "@boppin/catalog";
import {
  bopPagePath,
  isRealMatch,
  MADE,
  MUSIC_APP_PARAM,
  NEVER_AUTO_OPENS,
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
  return reader.previewBot || reader.crossSite === true ? null : musicAppParam(url, MUSIC_APP_PARAM);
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
function hasValue(query: URLSearchParams, name: (typeof NEVER_AUTO_OPENS)[number]): boolean {
  return query.getAll(name).some((value) => value !== "");
}

export function bopPageDecision(reader: Reader, url: URL, bop: Bop): Redirect | BopPageView {
  const id = bop.recording.id;

  const chosen = musicAppToSave(url, reader);
  if (chosen !== null) return redirect(`${shownUrl(id)}&saved=${chosen}`, savedCookie(chosen));

  const made = hasValue(url.searchParams, MADE);
  const held = reader.previewBot || NEVER_AUTO_OPENS.some((name) => hasValue(url.searchParams, name));
  const autoOpenReader = { savedMusicApp: held ? null : reader.savedMusicApp, maker: made };
  const link = autoOpenLink(bop, autoOpenReader);
  if (link !== null) return redirect(link.url);

  const savedMusicApp = reader.previewBot ? null : reader.savedMusicApp;
  return {
    savedMusicApp,
    notice: bopPageNotice(url, bop, savedMusicApp),
    stopUrl: savedMusicApp === null ? null : stopUrl(id),
    autoOpen: autoOpenReader.savedMusicApp,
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

export function changeDecision(reader: Reader, url: URL): WithoutPage {
  if (url.searchParams.has(ASKED)) {
    return {
      status: 204,
      ...(reader.asked || reader.previewBot || reader.crossSite === true ? {} : { cookie: savedCookie(ASKED) }),
    };
  }
  if (url.searchParams.has(MUSIC_APP_PARAM)) {
    const chosen = musicAppToSave(url, reader);
    return redirect(SETTINGS_PATH, chosen === null ? undefined : savedCookie(chosen));
  }
  const id = url.searchParams.get("id");
  if (reader.crossSite === true) {
    return redirect(id !== null && SHARE_ID_PATTERN.test(id) ? bopPagePath(id) : SETTINGS_PATH);
  }
  const query = reader.savedMusicApp === null ? "" : `?stopped=${reader.savedMusicApp}`;
  const back = id !== null && SHARE_ID_PATTERN.test(id) ? `${bopPagePath(id)}${query}` : SETTINGS_PATH;
  return redirect(back, clearedCookie());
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
