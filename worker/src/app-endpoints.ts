// The endpoints the boppin apps call, each versioned on its own (../docs/adr/0003-each-endpoint-is-versioned-on-its-own.md).
import { countryOrder, musicAppName, MUSIC_APPS_SHOWN, type Country, type MusicAppId } from "@boppin/catalog";
import { refused, type PasteInstead, type Refusal, type RefusalCode, type SourceMusicAppId } from "@boppin/paste";
import { readerCountry } from "@boppin/website";
import { SHARE_ID_PATTERN } from "@boppin/bop";
import type { BopStore } from "./bop-store";

export interface MusicAppsAnswer {
  /** How many of `musicApps` come before More apps. */
  shown: number;
  musicApps: { id: MusicAppId; name: string }[];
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

/** The music apps' answer depends on the request's country, which no shared cache keys on. */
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

/** What the app endpoints answer from: `RouterOptions.looksFor`'s parts. */
export interface AppParts {
  store: Pick<BopStore, "connect">;
  sourceMusicApps: readonly { id: SourceMusicAppId }[];
}

interface Endpoint {
  methods: readonly string[];
  /** `id` is the share ID in the address, for an endpoint in `BOP_ENDPOINTS`. */
  answer(request: Request, parts: AppParts, id: string): Response | Promise<Response>;
}

const READ = ["GET", "HEAD"];

const ENDPOINTS: ReadonlyMap<string, Endpoint> = new Map([
  ["/api/v1/music-apps", { methods: READ, answer: (request: Request) => Response.json(musicApps(readerCountry(request)), { headers: PRIVATE }) }],
]);

/** The endpoints with a bop's ID in their address. */
const BOP_ENDPOINTS: readonly (readonly [RegExp, Endpoint])[] = [[/^\/api\/v1\/bops\/([^/]+)\/live$/, { methods: ["GET"], answer: bopLive }]];

function endpointAt(pathname: string): { endpoint: Endpoint; id: string } | null {
  const endpoint = ENDPOINTS.get(pathname);
  if (endpoint !== undefined) return { endpoint, id: "" };
  for (const [pattern, endpoint] of BOP_ENDPOINTS) {
    const id = pattern.exec(pathname)?.[1];
    if (id !== undefined) return { endpoint, id };
  }
  return null;
}

/** Live links over the bop page's socket, each message naming the music app by `id` (`AppLiveMessage` in `@boppin/bop`). */
async function bopLive(request: Request, parts: AppParts, id: string): Promise<Response> {
  const noSuchBop = () => refusalAnswer(refused("noSuchBop"), parts.sourceMusicApps);
  if (!SHARE_ID_PATTERN.test(id)) return noSuchBop();
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return refusalAnswer(refused("noSuchEndpoint"), parts.sourceMusicApps, { status: 426, headers: { Upgrade: "websocket" } });
  }
  const response = await parts.store.connect(id, request, "app");
  // The bop's object answers a missing bop 404 before it looks at the upgrade.
  return response.status === 404 ? noSuchBop() : response;
}

/** The ended versions, by address, as `/api/v1/bops`: every address under one answers "Update boppin". */
export const ENDED_VERSIONS: ReadonlySet<string> = new Set();

const ENDPOINT_VERSION = /^\/api\/v\d+\/[^/]+/;

/** Every address under `/api/` but the browser's endpoints: an address no endpoint answers is refused as JSON too. */
export async function appEndpoint(request: Request, pathname: string, { parts, endedVersions }: { parts: AppParts; endedVersions: ReadonlySet<string> }): Promise<Response> {
  const { sourceMusicApps } = parts;
  const version = ENDPOINT_VERSION.exec(pathname)?.[0];
  if (version !== undefined && endedVersions.has(version)) return refusalAnswer(refused("appTooOld"), sourceMusicApps);
  const found = endpointAt(pathname);
  if (found === null) return refusalAnswer(refused("noSuchEndpoint"), sourceMusicApps);
  const { endpoint, id } = found;
  if (!endpoint.methods.includes(request.method)) {
    return refusalAnswer(refused("noSuchEndpoint"), sourceMusicApps, { status: 405, headers: { Allow: endpoint.methods.join(", ") } });
  }
  return endpoint.answer(request, parts, id);
}
