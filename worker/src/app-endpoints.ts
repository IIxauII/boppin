// The endpoints the boppin apps call, each versioned on its own (../docs/adr/0003-each-endpoint-is-versioned-on-its-own.md).
import { countryOrder, musicAppName, MUSIC_APPS_SHOWN, type Country, type MusicAppId } from "@boppin/catalog";
import { bopPagePath, isRealMatch, SHARE_ID_PATTERN, type Bop } from "@boppin/bop";
import { readPasteBox, Refusal, refused, SUGGEST_MIN_CHARS, type PasteInstead, type RefusalCode, type SongRow, type SourceMusicAppId } from "@boppin/paste";
import { inReaderOrder, isPreviewBot, readerCountry } from "@boppin/website";
import type { BopStore } from "./bop-store";
import { readSmall } from "./lib/http";
import { pastedHeaders, pasteRefusal, type Looks } from "./looks";
import type { SongSuggest } from "./song-search";

export interface MusicAppsAnswer {
  /** How many of `musicApps` come before More apps. */
  shown: number;
  musicApps: { id: MusicAppId; name: string }[];
}

export interface SuggestionsAnswer {
  /** Words get songs. A link or an ISRC gets none: the boppin app shows its "Bop this link" row. */
  kind: "words" | "link" | "isrc";
  /** Up to five, in Deezer's order. A picked one's `link` is the text the boppin app pastes. */
  songs: SongRow[];
}

/** Everything a bop page shows, so the boppin app holds no Catalog. */
export interface BopAnswer {
  bop: {
    id: string;
    /** The Receiver's address: never with the Maker's `?made=1`. */
    shortLink: string;
    title: string;
    artist: string;
    album: string | null;
    cover: string | null;
    /** How many of `musicApps` come before More apps. */
    shown: number;
    /** In the Worker's order for the request's country. Only a `real` link is Auto-opened. */
    musicApps: { id: MusicAppId; name: string; url: string; real: boolean }[];
  };
  /** True while any look for the bop runs, not only one this call started: the boppin app listens for Live links then. */
  looking: boolean;
}

/**
 * How every app endpoint refuses. No text and no language: the boppin app holds the texts, picks one
 * by `code` and fills in `values`, and shows one generic text for a code it doesn't know.
 */
export interface RefusalAnswer {
  refusal: {
    code: RefusalCode;
    values: Readonly<Record<string, string>>;
    canRetry: boolean;
    /**
     * What the Paste box says to paste instead, after the Refusal's own text, naming the switched-on
     * source music apps; null when the text says enough. The share entry leaves it out.
     */
    pasteInstead: { kind: PasteInstead; musicApps: { id: SourceMusicAppId; name: string }[] } | null;
  };
}

/** What an app endpoint is answered with, put together for each request as the router does. */
export interface AppParts {
  looks: Looks;
  store: Pick<BopStore, "open" | "connect">;
  /** The switched-on ones, which a Refusal's `pasteInstead` names. */
  sourceMusicApps: readonly { id: SourceMusicAppId }[];
}

interface AppCall {
  url: URL;
  ctx: ExecutionContext;
  parts: AppParts;
  /** The browser's song search, under the same Visitor limit: boppin apps and browsers are treated alike. */
  suggest: SongSuggest;
}

interface Endpoint {
  methods: readonly string[];
  /** Throws a Refusal to refuse. */
  answer(request: Request, call: AppCall): Promise<Response>;
}

/** The answers depend on the request's country, which no shared cache keys on. */
const PRIVATE = { "Cache-Control": "private, no-store" };

const named = <Id extends MusicAppId>(ids: readonly Id[]) => ids.map((id) => ({ id, name: musicAppName(id) }));

export function refusalAnswer(refusal: Refusal, sourceMusicApps: readonly { id: SourceMusicAppId }[], init: { status?: number; headers?: Record<string, string> } = {}): Response {
  const answer: RefusalAnswer = {
    refusal: {
      code: refusal.code,
      values: refusal.values,
      canRetry: refusal.tryAgain,
      pasteInstead: refusal.pasteInstead === null ? null : { kind: refusal.pasteInstead, musicApps: named(sourceMusicApps.map(({ id }) => id)) },
    },
  };
  return Response.json(answer, { status: init.status ?? refusal.status, headers: { ...init.headers, ...PRIVATE } });
}

/** No Saved music app: it never leaves the device, so the boppin app moves it to the front itself (`@boppin/catalog/cases/`). */
function musicApps(country: Country | null): MusicAppsAnswer {
  return { shown: MUSIC_APPS_SHOWN, musicApps: named(countryOrder(country)) };
}

/** The words go in the body, never the address, which goes into the Worker's logs. */
async function suggestions(request: Request, { url, suggest }: AppCall): Promise<SuggestionsAnswer> {
  const read = readPasteBox(await bodyText(request), url.hostname);
  if (read.kind !== "words") return { kind: read.kind, songs: [] };
  if ([...read.text].length < SUGGEST_MIN_CHARS) throw refused("songSearchShort", { letters: String(SUGGEST_MIN_CHARS) });
  const songs = await suggest(read.text);
  if (typeof songs === "string") throw refused(songs === "limit" ? "songSearchLimit" : "songSearchDown");
  return { kind: "words", songs };
}

/**
 * The `text` of a body `{ "text": … }`. A body that isn't one counts as an empty Paste box. JSON.parse's
 * error quotes the body, which may hold the typed words, so it never reaches a log.
 */
async function bodyText(request: Request): Promise<string> {
  const body = await readSmall(request.body, MAX_BODY_BYTES);
  try {
    const parsed: unknown = JSON.parse(body ?? "");
    return typeof parsed === "object" && parsed !== null && "text" in parsed && typeof parsed.text === "string" ? parsed.text : "";
  } catch {
    return "";
  }
}

/** The bop page's order with no Saved music app, for the same reason as `musicApps`. */
function bopAnswer(bop: Bop, looking: boolean, origin: string, country: Country | null): BopAnswer {
  const { recording } = bop;
  const { shown, more } = inReaderOrder(bop.links, { country, savedMusicApp: null });
  return {
    bop: {
      id: recording.id,
      shortLink: `${origin}${bopPagePath(recording.id)}`,
      title: recording.title,
      artist: recording.artist,
      album: recording.album,
      cover: recording.artworkUrl,
      shown: MUSIC_APPS_SHOWN,
      musicApps: [...shown, ...more].map((link) => ({ id: link.musicApp, name: musicAppName(link.musicApp), url: link.url, real: isRealMatch(link.match) })),
    },
    looking,
  };
}

const MAX_BODY_BYTES = 8 * 1024;

/**
 * The text as it came: a link shared to the share entry, or the Paste box's link or picked Suggestion,
 * read by the Worker's one link reader. A body that isn't `{text}` is nothing pasted.
 */
async function pastedText(request: Request): Promise<string> {
  const body = await readSmall(request.body, MAX_BODY_BYTES);
  if (body === null) throw refused("pasteTooLong");
  try {
    const { text } = JSON.parse(body) as { text?: unknown };
    return typeof text === "string" ? text : "";
  } catch {
    return "";
  }
}

async function makeBop(request: Request, { url, ctx, parts }: AppCall): Promise<Response> {
  try {
    const pasting = parts.looks.paste(await pastedText(request), url.hostname);
    // The share entry gives up after 15 s: the paste carries on without it, so Try again finds the bop.
    ctx.waitUntil(pasting.then((pasted) => pasted.look ?? undefined, () => undefined));
    const pasted = await pasting;
    // Another paste's or opening's look may hold the lock: only the bop's object knows.
    const looking = pasted.look !== null || ((await parts.store.open(pasted.bop.recording.id))?.looking ?? false);
    return Response.json(bopAnswer(pasted.bop, looking, url.origin, readerCountry(request)), { headers: { ...PRIVATE, ...pastedHeaders(pasted) } });
  } catch (error) {
    return refusalAnswer(pasteRefusal(error), parts.sourceMusicApps);
  }
}

const READ = ["GET", "HEAD"];

const ENDPOINTS: ReadonlyMap<string, Endpoint> = new Map<string, Endpoint>([
  ["/api/v1/music-apps", { methods: READ, answer: async (request) => Response.json(musicApps(readerCountry(request)), { headers: PRIVATE }) }],
  ["/api/v1/bops", { methods: ["POST"], answer: makeBop }],
  ["/api/v1/suggestions", { methods: ["POST"], answer: async (request, call) => Response.json(await suggestions(request, call), { headers: PRIVATE }) }],
]);

const BOP_ENDPOINTS: readonly (readonly [RegExp, (id: string) => Endpoint])[] = [
  // GET alone: a read can start a re-check, which a HEAD from a link checker shouldn't.
  [/^\/api\/v1\/bops\/([^/]+)$/, (id) => ({ methods: ["GET"], answer: (request, call) => readBop(request, call, id) })],
  [/^\/api\/v1\/bops\/([^/]+)\/live$/, (id) => ({ methods: ["GET"], answer: (request, { parts }) => bopLive(request, parts, id) })],
];

/** Opens the bop as its page does (`bopPageRoute`), so a Claimed link starts the same re-check boppin.de would. */
async function readBop(request: Request, { url, ctx, parts }: AppCall, id: string): Promise<Response> {
  const opened = SHARE_ID_PATTERN.test(id) ? await parts.looks.open(id, !isPreviewBot(request.headers.get("User-Agent"))) : null;
  if (opened === null) throw refused("noSuchBop");
  if (opened.look !== null) ctx.waitUntil(opened.look);
  return Response.json(bopAnswer(opened.bop, opened.looking, url.origin, readerCountry(request)), { headers: PRIVATE });
}

function endpointAt(pathname: string): Endpoint | null {
  const endpoint = ENDPOINTS.get(pathname);
  if (endpoint !== undefined) return endpoint;
  for (const [pattern, forBop] of BOP_ENDPOINTS) {
    const id = pattern.exec(pathname)?.[1];
    if (id !== undefined) return forBop(id);
  }
  return null;
}

/** Live links, each message naming the music app by `id` as a bop answer does (`src/live-messages.ts`). */
async function bopLive(request: Request, parts: AppParts, id: string): Promise<Response> {
  const noSuchBop = () => refusalAnswer(refused("noSuchBop"), parts.sourceMusicApps);
  if (!SHARE_ID_PATTERN.test(id)) return noSuchBop();
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return refusalAnswer(refused("noSuchEndpoint"), parts.sourceMusicApps, { status: 426, headers: { Upgrade: "websocket" } });
  }
  const response = await parts.store.connect(id, request, "boppinApp");
  // The bop's object answers a missing bop 404 before it looks at the upgrade.
  return response.status === 404 ? noSuchBop() : response;
}

/** The ended versions, by address, as `/api/v1/bops`: every address under one answers "Update boppin". */
export const ENDED_VERSIONS: ReadonlySet<string> = new Set();

const ENDPOINT_VERSION = /^\/api\/v\d+\/[^/]+/;

/** Every address under `/api/` but the browser's endpoints: an address no endpoint answers is refused as JSON too. */
export async function appEndpoint(
  request: Request,
  pathname: string,
  { endedVersions, ctx, parts, suggest }: { endedVersions: ReadonlySet<string>; ctx: ExecutionContext; parts: AppParts; suggest: SongSuggest },
): Promise<Response> {
  const { sourceMusicApps } = parts;
  const version = ENDPOINT_VERSION.exec(pathname)?.[0];
  if (version !== undefined && endedVersions.has(version)) return refusalAnswer(refused("appTooOld"), sourceMusicApps);
  const endpoint = endpointAt(pathname);
  if (endpoint === null) return refusalAnswer(refused("noSuchEndpoint"), sourceMusicApps);
  if (!endpoint.methods.includes(request.method)) {
    return refusalAnswer(refused("noSuchEndpoint"), sourceMusicApps, { status: 405, headers: { Allow: endpoint.methods.join(", ") } });
  }
  try {
    return await endpoint.answer(request, { url: new URL(request.url), ctx, parts, suggest });
  } catch (error) {
    if (error instanceof Refusal) return refusalAnswer(error, sourceMusicApps);
    throw error;
  }
}
