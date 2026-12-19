import { BOP_ANSWER, SHARE_ID_PATTERN } from "@boppin/bop";
import { MUSIC_APPS_ANSWER } from "@boppin/catalog";
import {
  notALink,
  readPasteBox,
  Refusal,
  refused,
  SUGGEST_MIN_CHARS,
  SUGGESTIONS_ANSWER,
  TEXT_REQUEST,
  type SourceMusicAppId,
  type SuggestionsAnswer,
} from "@boppin/paste";
import { readerCountry } from "@boppin/website";
import * as v from "valibot";
import { appAnswer, bopAnswer, musicApps, refusalAnswer } from "./app-answers";
import type { BopStore } from "./bops/bop-store";
import { LIVE_ENDPOINT } from "./bops/live-messages";
import { readSmall } from "./http/http";
import type { Looks } from "./looks/looks";
import { pasteAndOpen, type PasteAndOpen } from "./looks/paste-and-open";
import type { SongSuggest } from "./suggestions/song-search";

export interface AppParts {
  readonly looks: Looks;
  readonly store: Pick<BopStore, "open" | "connect">;
  readonly sourceMusicApps: readonly { readonly id: SourceMusicAppId }[];
}

interface AppCall {
  readonly endpoint: string;
  readonly url: URL;
  readonly bops: PasteAndOpen;
  readonly parts: AppParts;
  readonly suggest: SongSuggest;
  readonly pasteAllowed: () => Promise<boolean>;
}

interface Endpoint {
  /** Its address as the log names it, without the share ID, which is a value. */
  readonly name: string;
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

const TEXT_BODY = v.pipe(v.string(), v.parseJson(), TEXT_REQUEST);

/** Why a body can't be read stays unsaid: the issues quote it, and it may hold the typed words. */
function textIn(body: string): string {
  const read = v.safeParse(TEXT_BODY, body);
  return read.success ? read.output.text : "";
}

const MAX_BODY_BYTES = 8 * 1024;

async function pastedText(request: Request): Promise<string> {
  const body = await readSmall(request.body, MAX_BODY_BYTES);
  if (body === null) throw refused("pasteTooLong");
  return textIn(body);
}

async function makeBop(request: Request, { endpoint, url, bops, pasteAllowed }: AppCall): Promise<Response> {
  if (!(await pasteAllowed())) throw refused("pasteLimit");
  const pasted = await bops.paste(await pastedText(request), url.hostname, notALink());
  if (pasted instanceof Refusal) throw pasted;
  const answer = bopAnswer(pasted.bop, await pasted.looking(), url.origin, readerCountry(request));
  return appAnswer(endpoint, BOP_ANSWER, answer, { headers: pasted.headers });
}

const READ = ["GET", "HEAD"];

const ENDPOINTS: readonly Endpoint[] = [
  {
    name: "/api/v1/music-apps",
    methods: READ,
    answer: (request, { endpoint }) => appAnswer(endpoint, MUSIC_APPS_ANSWER, musicApps(readerCountry(request))),
  },
  { name: "/api/v1/bops", methods: ["POST"], answer: makeBop },
  {
    name: "/api/v1/suggestions",
    methods: ["POST"],
    answer: async (request, call) => appAnswer(call.endpoint, SUGGESTIONS_ANSWER, await suggestions(request, call)),
  },
];

// A read can start a re-check, which a HEAD from a link checker shouldn't.
const BOP_READS = [bopRead("/api/v1/bops/<id>", readBop), bopRead(LIVE_ENDPOINT, bopLive)];

function bopRead(name: string, answer: (request: Request, call: AppCall, id: string) => Promise<Response>) {
  return { name, answer, address: new RegExp(`^${name.replace("<id>", "([^/]+)")}$`, "u") };
}

async function readBop(request: Request, { endpoint, url, bops }: AppCall, id: string): Promise<Response> {
  const opened = await bops.open(request, id);
  if (opened instanceof Refusal) throw opened;
  return appAnswer(endpoint, BOP_ANSWER, bopAnswer(opened.bop, opened.looking, url.origin, readerCountry(request)));
}

function endpointAt(pathname: string): Endpoint | null {
  const endpoint = ENDPOINTS.find(({ name }) => name === pathname);
  if (endpoint !== undefined) return endpoint;
  for (const { name, answer, address } of BOP_READS) {
    const id = address.exec(pathname)?.[1];
    if (id !== undefined) return { name, methods: ["GET"], answer: (request, call) => answer(request, call, id) };
  }
  return null;
}

/** An address no endpoint answers may hold anything, so the log names them all alike. */
export function endpointName(pathname: string): string {
  return endpointAt(pathname)?.name ?? "/api/";
}

async function bopLive(request: Request, { endpoint, parts }: AppCall, id: string): Promise<Response> {
  if (!SHARE_ID_PATTERN.test(id)) throw refused("noSuchBop");
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return refusalAnswer(endpoint, refused("noSuchEndpoint"), parts.sourceMusicApps, {
      status: 426,
      headers: { Upgrade: "websocket" },
    });
  }
  const response = await parts.store.connect(id, request, "boppinApp");
  if (response.status === 404) throw refused("noSuchBop");
  return response;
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
  if (version !== undefined && endedVersions.has(version))
    return refusalAnswer(version, refused("appTooOld"), sourceMusicApps);
  const endpoint = endpointAt(pathname);
  if (endpoint === null) return refusalAnswer(endpointName(pathname), refused("noSuchEndpoint"), sourceMusicApps);
  if (!endpoint.methods.includes(request.method)) {
    return refusalAnswer(endpoint.name, refused("noSuchEndpoint"), sourceMusicApps, {
      status: 405,
      headers: { Allow: endpoint.methods.join(", ") },
    });
  }
  try {
    return await endpoint.answer(request, {
      endpoint: endpoint.name,
      url: new URL(request.url),
      bops: pasteAndOpen(parts, ctx),
      parts,
      suggest,
      pasteAllowed,
    });
  } catch (error) {
    if (error instanceof Refusal) return refusalAnswer(endpoint.name, error, sourceMusicApps);
    throw error;
  }
}
