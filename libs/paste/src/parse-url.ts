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

export type ShortRef = ShortOf<SourceMusicAppId>;

export interface BopRef {
  readonly kind: "bop";
  readonly id: string;
}

export interface IsrcRef {
  readonly kind: "isrc";
  readonly isrc: string;
}

export type ParsedLink = TrackRef | ShortRef | BopRef | IsrcRef;

export interface Words {
  readonly kind: "words";
  readonly text: string;
}

const BOPPIN_HOSTS = new Set(["boppin.de", "www.boppin.de"]);

const TARGET_ONLY: ReadonlyArray<[RegExp, string]> = [
  [/(^|\.)amazon\.[a-z.]+$/u, "Amazon Music"],
  [/(^|\.)soundcloud\.com$/u, "SoundCloud"],
  [/(^|\.)qobuz\.com$/u, "Qobuz"],
];

export function notALink(): Refusal {
  return refused("notALink");
}

function unknownSite(): Refusal {
  return refused("unknownSite");
}

const BARE_DOMAIN = /^[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/\S*)?$/u;

export const LONGEST_PASTE = RULES.longestPaste.value;

export function notASourceMusicApp(name: string): Refusal {
  return refused("notASourceMusicApp", { musicApp: name });
}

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

  // A bare domain is a link only on a host boppin knows: `will.i.am` is an artist, not a site.
  if (BARE_DOMAIN.test(text) && URL.canParse(`https://${text}`)) {
    const link = readUrl(new URL(`https://${text}`), ownHost);
    if (link !== null) return link;
  }
  return { kind: "words", text };
}

export function songSearchWords(input: string, ownHost?: string): string | null {
  try {
    const parsed = parseLink(input, ownHost);
    return parsed.kind === "words" ? parsed.text : null;
  } catch (error) {
    if (error instanceof Refusal) return null;
    throw error;
  }
}

export function readPasteBox(input: string, ownHost?: string): Words | { kind: "isrc" | "link" } {
  let parsed: ParsedLink | Words;
  try {
    parsed = parseLink(input, ownHost);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    // Refused text gets the link's row, because bopping it says why not.
    return error.code === "emptyPasteBox" ? { kind: "words", text: "" } : { kind: "link" };
  }
  if (parsed.kind === "words") return parsed;
  return { kind: parsed.kind === "isrc" ? "isrc" : "link" };
}

function readUrl(url: URL, ownHost: string | undefined): ParsedLink | null {
  const link = linkUrl(url);
  for (const musicApp of SOURCE_MUSIC_APP_IDS) {
    const read = SOURCE_MUSIC_APP_LINKS[musicApp].read(link);
    if (read !== null) return pastedRef(musicApp, read);
  }

  const { host, segments } = link;
  if (BOPPIN_HOSTS.has(host) || host === ownHost?.toLowerCase()) {
    // `/?r=<id>` is the landing page's old address for a bop.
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
    // Refused here, or the bare domain (`spotify.link`) would be read as words for a song search.
    case "no-path":
      throw unknownSite();
    default:
      return read satisfies never;
  }
}

export function findTrackUrl(text: string, musicApp: SourceMusicAppId): string | null {
  const page = SOURCE_MUSIC_APP_LINKS[musicApp].shortLinks?.page;
  return page?.trackUrl.exec(text)?.[0] ?? null;
}
