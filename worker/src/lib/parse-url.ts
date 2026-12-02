import { PasteError } from "./errors";
import { SHARE_ID_PATTERN } from "@boppin/bop";
import { asIsrc } from "./isrc";
import { linkTextIn, linkUrl } from "./link-url";
import { appName } from "@boppin/catalog";
import { SOURCE_APPS, type LinkRead, type ShortOf, type SourceApp, type SourceAppId, type TrackOf } from "../source-apps";

export { asIsrc, ISRC_PATTERN } from "./isrc";
export type { SourceAppId };

export type TrackRef = TrackOf<SourceAppId>;

/** Only a source app whose entry has short-link hosts gives one. */
export type ShortRef = ShortOf<SourceAppId>;

/** The share already exists, or did once. */
export interface ShareRef {
  kind: "share";
  id: string;
}

export interface IsrcRef {
  kind: "isrc";
  isrc: string;
}

export type ParsedLink = TrackRef | ShortRef | ShareRef | IsrcRef;

/** Paste box text that isn't a link: what a song search will look for. */
export interface Words {
  kind: "words";
  text: string;
}

const BOPPIN_HOSTS = new Set(["boppin.de", "www.boppin.de"]);

// Services boppin links *to* but can't read *from* yet.
const TARGET_ONLY: ReadonlyArray<[RegExp, string]> = [
  [/(^|\.)amazon\.[a-z.]+$/, "Amazon Music"],
  [/(^|\.)soundcloud\.com$/, "SoundCloud"],
  [/(^|\.)qobuz\.com$/, "Qobuz"],
];

/** Also what `paste` answers words with, should they reach it: the app refuses words before calling `paste`. */
export function notALink(): PasteError {
  return new PasteError("not_a_link", "That doesn't look like a link.", "song-link");
}

function unknownSite(): PasteError {
  return new PasteError("unsupported_service", "boppin doesn't know that site.", "song-link");
}

const BARE_DOMAIN = /^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i;

/** `name` is an App boppin knows but takes no paste from, now or at all: what to paste instead names only switched-on source apps, so never `name`. */
export function notASourceApp(name: string): PasteError {
  return new PasteError("unsupported_service", `${name} links can't be converted yet.`, "song-link");
}

/**
 * The paste box's text is a link when it is an ISRC, a `spotify:` URI, holds an http(s) link, or
 * is a bare domain on a host boppin knows (#142). Anything else is words: `will.i.am` is an
 * artist, not a site. `ownHost` is the host boppin itself is served from, so its links count as
 * share links on any deployment.
 */
export function parseLink(input: string, ownHost?: string): ParsedLink | Words {
  const text = input.trim();
  if (text.length === 0) throw new PasteError("empty", "Nothing to convert yet.", "song-link-or-song");
  if (text.length > 2048) throw new PasteError("not_a_link", "That's too long to be a song link.", "song-link");
  const isrc = asIsrc(text);
  if (isrc !== null) return { kind: "isrc", isrc };

  for (const app of SOURCE_APPS) {
    const read = app.links.readUri?.(text) ?? null;
    if (read !== null) return parsed(app, read);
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
    if (error instanceof PasteError) return null;
    throw error;
  }
}

/** Null when boppin doesn't know the link's host. */
function readUrl(url: URL, ownHost: string | undefined): ParsedLink | null {
  const link = linkUrl(url);
  for (const app of SOURCE_APPS) {
    const read = app.links.read(link);
    if (read !== null) return parsed(app, read);
  }

  const { host, segments } = link;
  if (BOPPIN_HOSTS.has(host) || host === ownHost?.toLowerCase()) {
    // A share page (/s/<id>) or the landing page's old address for one (/?r=<id>).
    const id = segments[0] === "s" && segments.length === 2 ? segments[1] : segments.length === 0 ? url.searchParams.get("r") : null;
    if (id != null && SHARE_ID_PATTERN.test(id)) return { kind: "share", id };
    throw new PasteError("not_a_link", "That boppin link doesn't point to a song.", "song-link");
  }

  for (const [pattern, name] of TARGET_ONLY) {
    if (pattern.test(host)) throw notASourceApp(name);
  }
  return null;
}

/** What the visitor is told about a link that is `app`'s but no song's is worded here, for every App alike. */
function parsed(app: SourceApp, read: LinkRead): TrackRef | ShortRef {
  switch (read.kind) {
    case "track":
      return { kind: "track", provider: app.id, id: read.id, storefront: read.storefront ?? null, canonical: app.links.canonical(read.id) };
    case "short":
      return { kind: "short", provider: app.id, url: read.url, canonical: read.url };
    case "other-page":
      throw new PasteError("unsupported_type", "boppin converts single songs for now, not albums, playlists or artists.");
    case "no-song":
      throw new PasteError("not_a_link", `That ${appName(app.id)} link doesn't point to a song.`);
    // Its bare domain stays a link, and is refused as its https link is.
    case "no-path":
      throw unknownSite();
  }
}

/** The first track link of `app` in a short link's landing page. */
export function findTrackUrl(text: string, app: SourceAppId): string | null {
  const page = SOURCE_APPS.find((candidate) => candidate.id === app)?.links.shortLinks?.page;
  return page?.trackUrl.exec(text)?.[0] ?? null;
}
