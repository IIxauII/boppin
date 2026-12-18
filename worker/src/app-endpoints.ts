// The endpoints the boppin apps call, each versioned on its own (../docs/adr/0003-each-endpoint-is-versioned-on-its-own.md).
import { countryOrder, musicAppName, MUSIC_APPS_SHOWN, type Country, type MusicAppId } from "@boppin/catalog";
import { bopPagePath, isRealMatch, SHARE_ID_PATTERN, type Bop } from "@boppin/bop";
import {
  notALink,
  readPasteBox,
  Refusal,
  refused,
  SUGGEST_MIN_CHARS,
  type PasteInstead,
  type RefusalCode,
  type SongRow,
  type SourceMusicAppId,
} from "@boppin/paste";
import { inReaderOrder, readerCountry } from "@boppin/website";
import type { BopStore } from "./bop-store";
import { readSmall } from "./lib/http";
import { field, text } from "./lib/json";
import type { Looks } from "./looks";
import { pasteAndOpen, type PasteAndOpen } from "./paste-and-open";
import type { SongSuggest } from "./song-search";

export interface MusicAppsAnswer {
  /** How many of `musicApps` come before More apps. */
  readonly shown: number;
  readonly musicApps: readonly { readonly id: MusicAppId; readonly name: string }[];
}

export interface SuggestionsAnswer {
  /** Words get songs. A link or an ISRC gets none: the boppin app shows its "Bop this link" row. */
  readonly kind: "words" | "link" | "isrc";
  /** Up to five, in Deezer's order. A picked one's `link` is the text the boppin app pastes. */
  readonly songs: readonly SongRow[];
}

/** Everything a bop page shows, so the boppin app holds no Catalog. */
export interface BopAnswer {
  readonly bop: {
    readonly id: string;
    /** The Receiver's address: never with the Maker's `?made=1`. */
    readonly shortLink: string;
    readonly title: string;
    readonly artist: string;
    readonly album: string | null;
    readonly cover: string | null;
    /** How many of `musicApps` come before More apps. */
    readonly shown: number;
    /** In the Worker's order for the request's country. Only a `real` link is Auto-opened. */
    readonly musicApps: readonly {
      readonly id: MusicAppId;
      readonly name: string;
      readonly url: string;
      readonly real: boolean;
    }[];
  };
  /** True while any look for the bop runs, not only one this call started: the boppin app listens for Live links then. */
  readonly looking: boolean;
}

/**
 * How every app endpoint refuses. No text and no language: the boppin app holds the texts, picks one
 * by `code` and fills in `values`, and shows one generic text for a code it doesn't know.
 */
export interface RefusalAnswer {
  readonly refusal: {
    readonly code: RefusalCode;
    readonly values: Readonly<Record<string, string>>;
    readonly canRetry: boolean;
    /**
     * What the Paste box says to paste instead, after the Refusal's own text, naming the switched-on
     * source music apps; null when the text says enough. The share entry leaves it out.
     */
    readonly pasteInstead: {
      readonly kind: PasteInstead;
      readonly musicApps: readonly { readonly id: SourceMusicAppId; readonly name: string }[];
    } | null;
  };
}

/** What an app endpoint is answered with, put together for each request as the router does. */
export interface AppParts {
  readonly looks: Looks;
  readonly store: Pick<BopStore, "open" | "connect">;
  /** The switched-on ones, which a Refusal's `pasteInstead` names. */
  readonly sourceMusicApps: readonly { readonly id: SourceMusicAppId }[];
}

interface AppCall {
  readonly url: URL;
  readonly bops: PasteAndOpen;
  readonly parts: AppParts;
  /** The browser's song search, under the same Visitor limit: boppin apps and browsers are treated alike. */
  readonly suggest: SongSuggest;
}

interface Endpoint {
  readonly methods: readonly string[];
  /** Throws a Refusal to refuse. */
  readonly answer: (request: Request, call: AppCall) => Response | Promise<Response>;
}

/** The answers depend on the request's country, which no shared cache keys on. */
const PRIVATE = { "Cache-Control": "private, no-store" };

const named = <Id extends MusicAppId>(ids: readonly Id[]) => ids.map((id) => ({ id, name: musicAppName(id) }));

export function refusalAnswer(
  refusal: Readonly<Refusal>,
  sourceMusicApps: readonly { readonly id: SourceMusicAppId }[],
  init: { readonly status?: number; readonly headers?: Readonly<Record<string, string>> } = {},
): Response {
  const answer: RefusalAnswer = {
    refusal: {
      code: refusal.code,
      values: refusal.values,
      canRetry: refusal.tryAgain,
      pasteInstead:
        refusal.pasteInstead === null
          ? null
          : { kind: refusal.pasteInstead, musicApps: named(sourceMusicApps.map(({ id }) => id)) },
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
  if (Array.from(read.text).length < SUGGEST_MIN_CHARS)
    throw refused("songSearchShort", { letters: String(SUGGEST_MIN_CHARS) });
  const songs = await suggest(read.text);
  if (typeof songs === "string") throw refused(songs === "limit" ? "songSearchLimit" : "songSearchDown");
  return { kind: "words", songs };
}

/** A body that is too long counts as an empty Paste box. */
async function bodyText(request: Request): Promise<string> {
  return textIn((await readSmall(request.body, MAX_BODY_BYTES)) ?? "");
}

/**
 * The `text` of a body `{ "text": … }`, empty for a body that isn't one. JSON.parse's error quotes the
 * body, which may hold the typed words, so it never reaches a log.
 */
function textIn(body: string): string {
  try {
    return text(field(JSON.parse(body), "text")) ?? "";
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
      musicApps: [...shown, ...more].map((link) => ({
        id: link.musicApp,
        name: musicAppName(link.musicApp),
        url: link.url,
        real: isRealMatch(link.match),
      })),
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
  return textIn(body);
}

async function makeBop(request: Request, { url, bops }: AppCall): Promise<Response> {
  const pasted = await bops.paste(await pastedText(request), url.hostname, notALink());
  if (pasted instanceof Refusal) throw pasted;
  return Response.json(bopAnswer(pasted.bop, await pasted.looking(), url.origin, readerCountry(request)), {
    headers: { ...PRIVATE, ...pasted.headers },
  });
}

const READ = ["GET", "HEAD"];

const ENDPOINTS: ReadonlyMap<string, Endpoint> = new Map<string, Endpoint>([
  [
    "/api/v1/music-apps",
    {
      methods: READ,
      answer: (request) => Response.json(musicApps(readerCountry(request)), { headers: PRIVATE }),
    },
  ],
  ["/api/v1/bops", { methods: ["POST"], answer: makeBop }],
  [
    "/api/v1/suggestions",
    {
      methods: ["POST"],
      answer: async (request, call) => Response.json(await suggestions(request, call), { headers: PRIVATE }),
    },
  ],
]);

const BOP_ENDPOINTS: readonly (readonly [RegExp, (id: string) => Endpoint])[] = [
  // GET alone: a read can start a re-check, which a HEAD from a link checker shouldn't.
  [
    /^\/api\/v1\/bops\/([^/]+)$/u,
    (id) => ({ methods: ["GET"], answer: (request, call) => readBop(request, call, id) }),
  ],
  [
    /^\/api\/v1\/bops\/([^/]+)\/live$/u,
    (id) => ({ methods: ["GET"], answer: (request, { parts }) => bopLive(request, parts, id) }),
  ],
];

/** Opens the bop as its page does, so a Claimed link starts the same re-check boppin.de would. */
async function readBop(request: Request, { url, bops }: AppCall, id: string): Promise<Response> {
  const opened = await bops.open(request, id);
  if (opened instanceof Refusal) throw opened;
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
    return refusalAnswer(refused("noSuchEndpoint"), parts.sourceMusicApps, {
      status: 426,
      headers: { Upgrade: "websocket" },
    });
  }
  const response = await parts.store.connect(id, request, "boppinApp");
  // The bop's object answers a missing bop 404 before it looks at the upgrade.
  return response.status === 404 ? noSuchBop() : response;
}

/** The ended versions, by address, as `/api/v1/bops`: every address under one answers "Update boppin". */
export const ENDED_VERSIONS: ReadonlySet<string> = new Set();

const ENDPOINT_VERSION = /^\/api\/v\d+\/[^/]+/u;

/** Every address under `/api/` but the browser's endpoints: an address no endpoint answers is refused as JSON too. */
export async function appEndpoint(
  request: Request,
  pathname: string,
  {
    endedVersions,
    ctx,
    parts,
    suggest,
  }: {
    readonly endedVersions: ReadonlySet<string>;
    readonly ctx: ExecutionContext;
    readonly parts: AppParts;
    readonly suggest: SongSuggest;
  },
): Promise<Response> {
  const { sourceMusicApps } = parts;
  const version = ENDPOINT_VERSION.exec(pathname)?.[0];
  if (version !== undefined && endedVersions.has(version)) return refusalAnswer(refused("appTooOld"), sourceMusicApps);
  const endpoint = endpointAt(pathname);
  if (endpoint === null) return refusalAnswer(refused("noSuchEndpoint"), sourceMusicApps);
  if (!endpoint.methods.includes(request.method)) {
    return refusalAnswer(refused("noSuchEndpoint"), sourceMusicApps, {
      status: 405,
      headers: { Allow: endpoint.methods.join(", ") },
    });
  }
  try {
    return await endpoint.answer(request, {
      url: new URL(request.url),
      bops: pasteAndOpen(parts, ctx),
      parts,
      suggest,
    });
  } catch (error) {
    if (error instanceof Refusal) return refusalAnswer(error, sourceMusicApps);
    throw error;
  }
}
