import { SHARE_ID_PATTERN } from "@boppin/bop";
import { notALink, readPasteBox, Refusal, refused, SUGGEST_MIN_CHARS, type SourceMusicAppId } from "@boppin/paste";
import { readerCountry } from "@boppin/website";
import { bopAnswer, musicApps, PRIVATE, refusalAnswer, type SuggestionsAnswer } from "./app-answers";
import type { BopStore } from "./bops/bop-store";
import { readSmall } from "./http/http";
import { field, text } from "./lib/json";
import type { Looks } from "./looks/looks";
import { pasteAndOpen, type PasteAndOpen } from "./looks/paste-and-open";
import type { SongSuggest } from "./suggestions/song-search";

export interface AppParts {
  readonly looks: Looks;
  readonly store: Pick<BopStore, "open" | "connect">;
  readonly sourceMusicApps: readonly { readonly id: SourceMusicAppId }[];
}

interface AppCall {
  readonly url: URL;
  readonly bops: PasteAndOpen;
  readonly parts: AppParts;
  readonly suggest: SongSuggest;
  readonly pasteAllowed: () => Promise<boolean>;
}

interface Endpoint {
  readonly methods: readonly string[];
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

async function bodyText(request: Request): Promise<string> {
  return textIn((await readSmall(request.body, MAX_BODY_BYTES)) ?? "");
}

function textIn(body: string): string {
  try {
    return text(field(JSON.parse(body), "text")) ?? "";
  } catch {
    // JSON.parse's error quotes the body, which may hold the typed words, so it must not reach a log.
    return "";
  }
}

const MAX_BODY_BYTES = 8 * 1024;

async function pastedText(request: Request): Promise<string> {
  const body = await readSmall(request.body, MAX_BODY_BYTES);
  if (body === null) throw refused("pasteTooLong");
  return textIn(body);
}

async function makeBop(request: Request, { url, bops, pasteAllowed }: AppCall): Promise<Response> {
  if (!(await pasteAllowed())) throw refused("pasteLimit");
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
  // A read can start a re-check, which a HEAD from a link checker shouldn't.
  [
    /^\/api\/v1\/bops\/([^/]+)$/u,
    (id) => ({ methods: ["GET"], answer: (request, call) => readBop(request, call, id) }),
  ],
  [
    /^\/api\/v1\/bops\/([^/]+)\/live$/u,
    (id) => ({ methods: ["GET"], answer: (request, { parts }) => bopLive(request, parts, id) }),
  ],
];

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
  return response.status === 404 ? noSuchBop() : response;
}

/** By address, such as `/api/v1/bops`. */
export const ENDED_VERSIONS: ReadonlySet<string> = new Set();

const ENDPOINT_VERSION = /^\/api\/v\d+\/[^/]+/u;

export async function appEndpoint(
  request: Request,
  pathname: string,
  {
    endedVersions,
    ctx,
    parts,
    suggest,
    pasteAllowed,
  }: {
    readonly endedVersions: ReadonlySet<string>;
    readonly ctx: ExecutionContext;
    readonly parts: AppParts;
    readonly suggest: SongSuggest;
    readonly pasteAllowed: () => Promise<boolean>;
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
      pasteAllowed,
    });
  } catch (error) {
    if (error instanceof Refusal) return refusalAnswer(error, sourceMusicApps);
    throw error;
  }
}
