// The endpoints the boppin apps call, each versioned on its own (../docs/adr/0003-each-endpoint-is-versioned-on-its-own.md).
import { countryOrder, musicAppName, MUSIC_APPS_SHOWN, type Country, type MusicAppId } from "@boppin/catalog";
import { refused, type PasteInstead, type Refusal, type RefusalCode, type SourceMusicAppId } from "@boppin/paste";
import { readerCountry } from "@boppin/website";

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
  error: {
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

/** Answers kept by no shared cache: a bop's can change, and the music apps' depend on the request's country. */
const PRIVATE = { "Cache-Control": "private, no-store" };

export function refusalAnswer(refusal: Refusal, sourceMusicApps: readonly { id: SourceMusicAppId }[], init: { status?: number; headers?: Record<string, string> } = {}): Response {
  const answer: RefusalAnswer = {
    error: {
      code: refusal.code,
      values: refusal.values,
      canRetry: refusal.tryAgain,
      pasteInstead:
        refusal.pasteInstead === null ? null : { kind: refusal.pasteInstead, musicApps: sourceMusicApps.map(({ id }) => ({ id, name: musicAppName(id) })) },
    },
  };
  return Response.json(answer, { status: init.status ?? refusal.status, headers: { ...init.headers, ...PRIVATE } });
}

/** No Saved music app: it never leaves the device, so the boppin app moves it to the front itself (`@boppin/catalog/cases/`). */
function musicApps(country: Country | null): MusicAppsAnswer {
  return { shown: MUSIC_APPS_SHOWN, musicApps: countryOrder(country).map((id) => ({ id, name: musicAppName(id) })) };
}

interface Endpoint {
  methods: readonly string[];
  answer(request: Request): unknown;
}

const READ = ["GET", "HEAD"];

const ENDPOINTS: ReadonlyMap<string, Endpoint> = new Map([["/api/v1/music-apps", { methods: READ, answer: (request: Request) => musicApps(readerCountry(request)) }]]);

/**
 * The versions ended so far, by address, as `/api/v1/bops`: each is ended case by case, after reading
 * who still calls it in the request logs. Every address under one answers "Update boppin".
 */
export const ENDED_VERSIONS: ReadonlySet<string> = new Set();

const ENDPOINT_VERSION = /^\/api\/v\d+\/[^/]+/;

/** Every address under `/api/` but the browser's endpoints: an address no endpoint answers is refused as JSON too. */
export function appEndpoint(
  request: Request,
  pathname: string,
  { sourceMusicApps, endedVersions }: { sourceMusicApps: readonly { id: SourceMusicAppId }[]; endedVersions: ReadonlySet<string> },
): Response {
  const version = ENDPOINT_VERSION.exec(pathname)?.[0];
  if (version !== undefined && endedVersions.has(version)) return refusalAnswer(refused("appTooOld"), sourceMusicApps);
  const endpoint = ENDPOINTS.get(pathname);
  if (endpoint === undefined) return refusalAnswer(refused("noSuchEndpoint"), sourceMusicApps);
  if (!endpoint.methods.includes(request.method)) {
    return refusalAnswer(refused("noSuchEndpoint"), sourceMusicApps, { status: 405, headers: { Allow: endpoint.methods.join(", ") } });
  }
  return Response.json(endpoint.answer(request), { headers: PRIVATE });
}
