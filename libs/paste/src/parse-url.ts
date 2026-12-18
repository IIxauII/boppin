import { SHARE_ID_PATTERN } from "@boppin/bop";
import { RULES } from "@boppin/look/rules";
import { musicAppName } from "@boppin/catalog";
import { asIsrc } from "./isrc";
import { linkTextIn, linkUrl, type LinkUrl } from "./link-url";
import { Refusal, refused } from "./refusals";
import {
  SOURCE_MUSIC_APP_IDS,
  SOURCE_MUSIC_APP_LINKS,
  type LinkRead,
  type ShortOf,
  type SourceMusicAppId,
  type TrackOf,
} from "./source-music-app-links";

export type TrackRef = TrackOf<SourceMusicAppId>;

/** Only a source music app whose entry has short-link hosts gives one. */
export type ShortRef = ShortOf<SourceMusicAppId>;

/** The bop already exists, or did once. */
export interface BopRef {
  readonly kind: "bop";
  readonly id: string;
}

export interface IsrcRef {
  readonly kind: "isrc";
  readonly isrc: string;
}

export type ParsedLink = TrackRef | ShortRef | BopRef | IsrcRef;

/** Paste box text that isn't a link: what a song search will look for. */
export interface Words {
  readonly kind: "words";
  readonly text: string;
}

const BOPPIN_HOSTS = new Set(["boppin.de", "www.boppin.de"]);

// Music apps boppin links *to* but can't read *from* yet.
const TARGET_ONLY: ReadonlyArray<[RegExp, string]> = [
  [/(^|\.)amazon\.[a-z.]+$/u, "Amazon Music"],
  [/(^|\.)soundcloud\.com$/u, "SoundCloud"],
  [/(^|\.)qobuz\.com$/u, "Qobuz"],
];

/** Also what `paste` answers words with, should they reach it: the router refuses words before calling `paste`. */
export function notALink(): Refusal {
  return refused("notALink");
}

function unknownSite(): Refusal {
  return refused("unknownSite");
}

const BARE_DOMAIN = /^[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/\S*)?$/u;

/** The longest text boppin takes, in UTF-16 code units counted before any trimming (`cases/longest-paste.json`). */
export const LONGEST_PASTE = RULES.longestPaste.value;

/** `name` is a music app boppin knows but takes no paste from, now or at all: what to paste instead names only switched-on source music apps, so never `name`. */
export function notASourceMusicApp(name: string): Refusal {
  return refused("notASourceMusicApp", { musicApp: name });
}

/**
 * The paste box's text is a link when it is an ISRC, a `spotify:` URI, holds an http(s) link, or
 * is a bare domain on a host boppin knows (#142). Anything else is words: `will.i.am` is an
 * artist, not a site. `ownHost` is the host boppin itself is served from, so its links count as
 * bops' short links on any deployment.
 */
export function parseLink(input: string, ownHost?: string): ParsedLink | Words {
  if (input.length > LONGEST_PASTE) throw refused("pasteTooLong");
  const text = input.trim();
  if (text.length === 0) throw refused("emptyPasteBox");
  const isrc = asIsrc(text);
  if (isrc !== null) return { kind: "isrc", isrc };

  for (const musicApp of SOURCE_MUSIC_APP_IDS) {
    const read = SOURCE_MUSIC_APP_LINKS[musicApp].readUri?.(text) ?? null;
    if (read !== null) return pastedRef(musicApp, read);
  }

  const embedded = linkTextIn(text);
  if (embedded !== null) {
    let url: URL;
    try {
      url = new URL(embedded);
    } catch {
      throw notALink();
    }
    const link = readUrl(url, ownHost);
    if (link === null) throw unknownSite();
    return link;
  }
  if (text.startsWith("spotify:")) throw notALink();

  if (BARE_DOMAIN.test(text) && URL.canParse(`https://${text}`)) {
    const link = readUrl(new URL(`https://${text}`), ownHost);
    if (link !== null) return link;
  }
  return { kind: "words", text };
}

/**
 * The words of a song search, or null for text that is a paste: a link, or text a paste would be
 * refused for. Half-typed text is no paste yet, so it gets no message here.
 */
export function songSearchWords(input: string, ownHost?: string): string | null {
  try {
    const parsed = parseLink(input, ownHost);
    return parsed.kind === "words" ? parsed.text : null;
  } catch (error) {
    if (error instanceof Refusal) return null;
    throw error;
  }
}

/**
 * What the Paste box holds, for Suggestions: words to search for, an ISRC, or a link. Empty text is
 * words, too few of them. Text a paste would be refused for counts as a link, as `songSearchWords`
 * counts it as a paste: it gets the link's row, and bopping it says why not.
 */
export function readPasteBox(input: string, ownHost?: string): Words | { kind: "isrc" | "link" } {
  let parsed: ParsedLink | Words;
  try {
    parsed = parseLink(input, ownHost);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return error.code === "emptyPasteBox" ? { kind: "words", text: "" } : { kind: "link" };
  }
  if (parsed.kind === "words") return parsed;
  return { kind: parsed.kind === "isrc" ? "isrc" : "link" };
}

/** Null when boppin doesn't know the link's host. */
function readUrl(url: URL, ownHost: string | undefined): ParsedLink | null {
  const link = linkUrl(url);
  for (const musicApp of SOURCE_MUSIC_APP_IDS) {
    const read = SOURCE_MUSIC_APP_LINKS[musicApp].read(link);
    if (read !== null) return pastedRef(musicApp, read);
  }

  const { host, segments } = link;
  if (BOPPIN_HOSTS.has(host) || host === ownHost?.toLowerCase()) {
    // A bop page (/s/<id>) or the landing page's old address for one (/?r=<id>).
    const id =
      segments[0] === "s" && segments.length === 2
        ? segments[1]
        : segments.length === 0
          ? url.searchParams.get("r")
          : null;
    if (id !== undefined && id !== null && SHARE_ID_PATTERN.test(id)) return { kind: "bop", id };
    throw refused("boppinLinkNotABop");
  }

  for (const [pattern, name] of TARGET_ONLY) {
    if (pattern.test(host)) throw notASourceMusicApp(name);
  }
  return null;
}

/**
 * A source music app's song in a link another service answered with, such as MusicBrainz, read as a
 * pasted one is, so both give one track. Null for anything else: a short link, another page, another
 * host. Nothing is refused.
 */
export function readTrackLink(link: LinkUrl): TrackRef | null {
  for (const musicApp of SOURCE_MUSIC_APP_IDS) {
    const read = SOURCE_MUSIC_APP_LINKS[musicApp].read(link);
    if (read !== null) return read.kind === "track" ? track(musicApp, read) : null;
  }
  return null;
}

function track(musicApp: SourceMusicAppId, read: Extract<LinkRead, { kind: "track" }>): TrackRef {
  return {
    kind: "track",
    musicApp,
    id: read.id,
    storefront: read.storefront ?? null,
    canonical: SOURCE_MUSIC_APP_LINKS[musicApp].canonical(read.id),
  };
}

/** What the person who pasted is told about a link that is `musicApp`'s but no song's is worded here, for every music app alike. */
function pastedRef(musicApp: SourceMusicAppId, read: LinkRead): TrackRef | ShortRef {
  switch (read.kind) {
    case "track":
      return track(musicApp, read);
    case "short":
      return { kind: "short", musicApp, url: read.url, canonical: read.url };
    case "other-page":
      throw refused("notASong");
    case "no-song":
      throw refused("notASongLink", { musicApp: musicAppName(musicApp) });
    // Its bare domain stays a link, and is refused as its https link is.
    case "no-path":
      throw unknownSite();
    default:
      return read satisfies never;
  }
}

/** The first track link of `musicApp` in a short link's landing page. */
export function findTrackUrl(text: string, musicApp: SourceMusicAppId): string | null {
  const page = SOURCE_MUSIC_APP_LINKS[musicApp].shortLinks?.page;
  return page?.trackUrl.exec(text)?.[0] ?? null;
}
