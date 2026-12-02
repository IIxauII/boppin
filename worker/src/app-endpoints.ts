// The endpoints the boppin apps call, each versioned on its own (../docs/adr/0003-each-endpoint-is-versioned-on-its-own.md).
import { countryOrder, musicAppName, MUSIC_APPS_SHOWN, type Country, type MusicAppId } from "@boppin/catalog";
import { isRealMatch, type Bop } from "@boppin/bop";
import { Refusal, refused, type PasteInstead, type RefusalCode, type SourceMusicAppId } from "@boppin/paste";
import { inReaderOrder, readerCountry } from "@boppin/website";
import { readSmall } from "./lib/http";
import { describe, logError } from "./lib/log";
import type { Looks } from "./looks";

export interface MusicAppsAnswer {
  /** How many of `musicApps` come before More apps. */
  shown: number;
  musicApps: { id: MusicAppId; name: string }[];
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
  /** The switched-on ones, which a Refusal's `pasteInstead` names. */
  sourceMusicApps: readonly { id: SourceMusicAppId }[];
}

interface AppCall {
  url: URL;
  ctx: ExecutionContext;
  parts: AppParts;
}

interface Endpoint {
  methods: readonly string[];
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

/** The bop page's order with no Saved music app, for the same reason as `musicApps`. */
function bopAnswer(bop: Bop, looking: boolean, origin: string, country: Country | null): BopAnswer {
  const { recording } = bop;
  const { shown, more } = inReaderOrder(bop.links, { country, savedMusicApp: null });
  return {
    bop: {
      id: recording.id,
      shortLink: `${origin}/s/${recording.id}`,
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
    // As the browser's paste: whether music apps were asked before the answer.
    const headers = { ...PRIVATE, "X-Boppin-Cache": pasted.cached ? "HIT" : "MISS", "X-Boppin-Upstream-Calls": String(pasted.upstreamCalls) };
    return Response.json(bopAnswer(pasted.bop, pasted.looking, url.origin, readerCountry(request)), { headers });
  } catch (error) {
    if (!(error instanceof Refusal)) logError({ event: "paste_failed", error: describe(error) });
    return refusalAnswer(error instanceof Refusal ? error : refused("lookFailed"), parts.sourceMusicApps);
  }
}

const READ = ["GET", "HEAD"];

const ENDPOINTS: ReadonlyMap<string, Endpoint> = new Map<string, Endpoint>([
  ["/api/v1/music-apps", { methods: READ, answer: async (request) => Response.json(musicApps(readerCountry(request)), { headers: PRIVATE }) }],
  ["/api/v1/bops", { methods: ["POST"], answer: makeBop }],
]);

/** The ended versions, by address, as `/api/v1/bops`: every address under one answers "Update boppin". */
export const ENDED_VERSIONS: ReadonlySet<string> = new Set();

const ENDPOINT_VERSION = /^\/api\/v\d+\/[^/]+/;

/** Every address under `/api/` but the browser's endpoints: an address no endpoint answers is refused as JSON too. */
export async function appEndpoint(request: Request, pathname: string, { endedVersions, ctx, parts }: { endedVersions: ReadonlySet<string>; ctx: ExecutionContext; parts: AppParts }): Promise<Response> {
  const { sourceMusicApps } = parts;
  const version = ENDPOINT_VERSION.exec(pathname)?.[0];
  if (version !== undefined && endedVersions.has(version)) return refusalAnswer(refused("appTooOld"), sourceMusicApps);
  const endpoint = ENDPOINTS.get(pathname);
  if (endpoint === undefined) return refusalAnswer(refused("noSuchEndpoint"), sourceMusicApps);
  if (!endpoint.methods.includes(request.method)) {
    return refusalAnswer(refused("noSuchEndpoint"), sourceMusicApps, { status: 405, headers: { Allow: endpoint.methods.join(", ") } });
  }
  return endpoint.answer(request, { url: new URL(request.url), ctx, parts });
}
