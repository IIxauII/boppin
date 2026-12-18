// The endpoints the boppin apps call, each versioned on its own (../docs/adr/0003-each-endpoint-is-versioned-on-its-own.md).
import { SHARE_ID_PATTERN } from "@boppin/bop";
import { notALink, readPasteBox, Refusal, refused, SUGGEST_MIN_CHARS, type SourceMusicAppId } from "@boppin/paste";
import { readerCountry } from "@boppin/website";
import { bopAnswer, musicApps, PRIVATE, refusalAnswer, type SuggestionsAnswer } from "./app-answers";
import type { BopStore } from "./bop-store";
import { readSmall } from "./lib/http";
import { field, text } from "./lib/json";
import type { Looks } from "./looks";
import { pasteAndOpen, type PasteAndOpen } from "./paste-and-open";
import type { SongSuggest } from "./song-search";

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
