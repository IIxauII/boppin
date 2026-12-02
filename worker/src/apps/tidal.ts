/** How boppin reaches TIDAL: its official API, with a client-credentials token. */
import { AnsweredError, PasteError, ThrottledError, musicServiceNotAnswering } from "../lib/errors";
import { ask, type Answer } from "../lib/http";
import { canMatchFuzzily, pickBestMatch, titleForSearch } from "../lib/normalize";
import type { Finder } from "../real-links";
import type { SecretValues } from "../secrets";
import type { SourceAppLinks, TrackOf } from "../source-apps";
import type { AppLink } from "@boppin/bop";
import type { Candidate, Fetcher, TrackMeta } from "../types";
import { onAppHost } from "@boppin/catalog";

const HOSTS = new Set(["tidal.com", "www.tidal.com", "listen.tidal.com"]);
const OTHER_PAGES = new Set(["album", "playlist", "artist", "mix", "video"]);

/** `segments` without `/browse`. The web player opens a song inside its album: `/album/<n>/track/<id>`. */
function trackId(segments: readonly string[]): string | null {
  let rest = segments;
  if (rest[0] === "album" && rest[2] === "track") rest = rest.slice(2);
  if (rest.at(-1) === "u") rest = rest.slice(0, -1);
  const [type, id] = rest;
  return rest.length === 2 && type === "track" && /^\d+$/.test(id!) ? id! : null;
}

/** No short links: Tidal's wait until a real one has been seen. */
export const tidalLinks: SourceAppLinks = {
  read({ host, segments }) {
    const known = HOSTS.has(host);
    if (!known && !host.endsWith(".tidal.com")) return null;
    const rest = segments[0] === "browse" ? segments.slice(1) : segments;
    const id = known ? trackId(rest) : null;
    if (id !== null) return { kind: "track", id };
    return known && rest[0] !== undefined && OTHER_PAGES.has(rest[0]) ? { kind: "other-page" } : { kind: "no-song" };
  },
  canonical: (id) => `https://tidal.com/track/${id}`,
};

export const TIDAL_SECRETS = ["TIDAL_CLIENT_ID", "TIDAL_CLIENT_SECRET"] as const;

const TOKEN_URL = "https://auth.tidal.com/v1/oauth2/token";
const API = "https://openapi.tidal.com/v2";
const COUNTRY = "DE";
/** A token this close to its end isn't used: a look that started with it may still be asking. */
const TOKEN_MARGIN_MS = 5 * 60 * 1000;
/** A look has 30 s for every finder; TIDAL asks for 4. */
const MAX_WAIT_SECONDS = 5;
const MAX_QUERY_LENGTH = 256;

export interface TidalAccessDeps {
  now(): number;
  sharedCache(): Cache | null;
  sleep?(ms: number): Promise<void>;
}

/** Built once per isolate, so its token outlives the invocation that fetched it. */
export interface TidalAccess {
  forLook(fetcher: Fetcher): TidalLook;
}

export interface TidalLook {
  /** The most popular of TIDAL's tracks with the ISRC, or null when TIDAL has none. Throws when TIDAL fails. */
  findByIsrc(isrc: string, secrets: SecretValues): Promise<AppLink | null>;
  /**
   * The ISRC of the search hit the fuzzy rule takes for `details`, or null. A paste is waiting, so
   * a refused call isn't sent again: it throws ThrottledError at once. Throws when TIDAL fails.
   */
  searchIsrc(details: TrackMeta, secrets: SecretValues): Promise<string | null>;
  /**
   * A pasted track's details, marked `notKept`: TIDAL's Developer Terms (v3.0) allow only
   * "temporary caching" of its metadata and cover art, so they serve to find the song on another
   * App (#95). Throws a PasteError when TIDAL lacks the track or doesn't answer.
   */
  source(track: TrackOf<"tidal">, secrets: SecretValues): Promise<{ meta: TrackMeta; link: AppLink }>;
}

export function tidalAccess(deps: TidalAccessDeps): TidalAccess {
  let held: Token | null = null;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  async function token(fetcher: Fetcher, secrets: SecretValues, options: { fetchNew: boolean; patient: boolean }): Promise<{ value: string; fetchedNow: boolean }> {
    const clientId = secrets.TIDAL_CLIENT_ID ?? "";
    if (!options.fetchNew) {
      if (held !== null && held.clientId === clientId && held.expiresAt > deps.now()) return { value: held.value, fetchedNow: false };
      const mirrored = await readMirror(clientId);
      if (mirrored !== null) {
        held = mirrored;
        return { value: held.value, fetchedNow: false };
      }
    }
    const credentials = btoa(`${clientId}:${secrets.TIDAL_CLIENT_SECRET ?? ""}`);
    const answered = await waitingOutOneRefusal(() =>
      ask(fetcher, TOKEN_URL, {
        label: "TIDAL token",
        read: "json",
        headers: { Authorization: `Basic ${credentials}` },
        form: { grant_type: "client_credentials" },
        refuses: [429],
      }),
      options.patient,
    );
    const body = answered as { access_token?: unknown; expires_in?: unknown };
    if (typeof body.access_token !== "string" || typeof body.expires_in !== "number") throw new Error("TIDAL token answer has no token");
    held = { clientId, value: body.access_token, expiresAt: deps.now() + body.expires_in * 1000 - TOKEN_MARGIN_MS };
    await writeMirror(held);
    return { value: held.value, fetchedNow: true };
  }

  /**
   * Every TIDAL call on this client ID shares one limit (#88): a burst of about 7, then about 2 a
   * second, and a 429 with `Retry-After: 4` past that. A refused call is sent once more after the
   * wait, unless the caller isn't `patient`; refused again, it throws ThrottledError, which finds
   * nothing without failing the look.
   */
  async function waitingOutOneRefusal<T>(send: () => Promise<Answer<T>>, patient: boolean): Promise<T> {
    for (let tries = 1; ; tries++) {
      const answer = await send();
      if (answer.kind === "answered") return answer.body;
      if (answer.kind !== "refused") throw answer.error;
      if (!patient || tries === 2 || answer.retryAfterSeconds > MAX_WAIT_SECONDS) throw new ThrottledError("TIDAL", answer.status, answer.retryAfterSeconds);
      await sleep(answer.retryAfterSeconds * 1000);
    }
  }

  // The mirror is an optimisation: without it, each fresh isolate fetches a token of its own.
  async function readMirror(clientId: string): Promise<Token | null> {
    try {
      const cached = await deps.sharedCache()?.match(mirrorKey(clientId));
      if (cached === undefined) return null;
      const { value, expiresAt } = (await cached.json()) as Partial<Token>;
      return typeof value === "string" && typeof expiresAt === "number" && expiresAt > deps.now() ? { clientId, value, expiresAt } : null;
    } catch {
      return null;
    }
  }

  async function writeMirror(token: Token): Promise<void> {
    const maxAge = Math.floor((token.expiresAt - deps.now()) / 1000);
    try {
      const body = JSON.stringify({ value: token.value, expiresAt: token.expiresAt });
      await deps.sharedCache()?.put(mirrorKey(token.clientId), new Response(body, { headers: { "Cache-Control": `max-age=${maxAge}` } }));
    } catch {
      // See readMirror.
    }
  }

  async function askWithToken(fetcher: Fetcher, secrets: SecretValues, url: string, label: string, { patient } = { patient: true }): Promise<unknown> {
    const send = (bearer: string) =>
      waitingOutOneRefusal(
        () => ask(fetcher, url, { label, read: "json", headers: { Authorization: `Bearer ${bearer}`, Accept: "application/vnd.api+json" }, refuses: [429] }),
        patient,
      );
    const current = await token(fetcher, secrets, { fetchNew: false, patient });
    try {
      return await send(current.value);
    } catch (error) {
      // A token held from earlier can be revoked before its end; one fetched just now being refused is the key.
      if (current.fetchedNow || !(error instanceof AnsweredError) || error.status !== 401) throw error;
      return send((await token(fetcher, secrets, { fetchNew: true, patient })).value);
    }
  }

  return {
    forLook: (fetcher) => ({
      async findByIsrc(isrc, secrets) {
        const url = `${API}/tracks?filter[isrc]=${encodeURIComponent(isrc)}&countryCode=${COUNTRY}`;
        return mostPopular(await askWithToken(fetcher, secrets, url, "TIDAL tracks"), isrc);
      },

      async searchIsrc(details, secrets) {
        if (!canMatchFuzzily(details)) return null;
        // In the order #88 measured: both of its Deezer misses were TIDAL's first hit.
        const words = Array.from(`${titleForSearch(details.title)} ${details.artist}`.trim());
        // TIDAL refuses a longer query with a 400; the title comes first, so a long artist list is cut.
        const query = encodeURIComponent(words.slice(0, MAX_QUERY_LENGTH).join(""));
        const url = `${API}/searchResults?filter[query]=${query}&countryCode=${COUNTRY}&include=tracks,tracks.artists`;
        const hits = searchHits(await askWithToken(fetcher, secrets, url, "TIDAL search", { patient: false }));
        return pickBestMatch(details, hits)?.isrc ?? null;
      },

      async source(track, secrets) {
        const url = `${API}/tracks/${encodeURIComponent(track.id)}?countryCode=${COUNTRY}&include=artists`;
        let body: unknown;
        try {
          body = await askWithToken(fetcher, secrets, url, "TIDAL track");
        } catch (error) {
          if (error instanceof AnsweredError && error.status === 404) throw new PasteError("not_found", "Tidal doesn't have a song at that link.");
          if (error instanceof ThrottledError || (error instanceof AnsweredError && error.status >= 500)) throw musicServiceNotAnswering();
          throw error;
        }
        const meta = trackMeta(body, track.id);
        if (meta === null) throw new Error(`TIDAL's answer for track ${track.id} changed shape`);
        return { meta, link: { provider: "tidal", providerId: track.id, url: tidalLinks.canonical(track.id), match: "source" } };
      },
    }),
  };
}

interface Token {
  /** A token belongs to the client it was fetched for: a changed secret mustn't keep the old one. */
  clientId: string;
  value: string;
  expiresAt: number;
}

const mirrorKey = (clientId: string): string => `https://tidal.boppin.invalid/token/${encodeURIComponent(clientId)}`;

interface TidalTrack {
  id?: unknown;
  attributes?: {
    isrc?: unknown;
    popularity?: unknown;
    externalLinks?: Array<{ href?: unknown; meta?: { type?: unknown } }>;
  };
}

/** One ISRC is on the original and on every compilation that carries it: the original is by far the most popular (#88). */
function mostPopular(body: unknown, isrc: string): AppLink | null {
  const data = (body as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) throw new Error("TIDAL tracks answer has no data");
  let best: { link: AppLink; popularity: number } | null = null;
  for (const track of data as TidalTrack[]) {
    const { attributes } = track;
    if (typeof track.id !== "string" || typeof attributes?.isrc !== "string" || attributes.isrc.toUpperCase() !== isrc.toUpperCase()) continue;
    const href = attributes.externalLinks?.find((link) => link.meta?.type === "TIDAL_SHARING")?.href;
    if (typeof href !== "string") continue;
    const link: AppLink = { provider: "tidal", providerId: track.id, url: href, match: "isrc" };
    if (!onAppHost(link)) continue;
    const popularity = typeof attributes.popularity === "number" ? attributes.popularity : 0;
    if (best === null || popularity > best.popularity) best = { link, popularity };
  }
  return best?.link ?? null;
}

interface Resource {
  id?: unknown;
  type?: unknown;
  attributes?: { title?: unknown; version?: unknown; isrc?: unknown; duration?: unknown; name?: unknown };
  relationships?: { artists?: { data?: Array<{ id?: unknown }> }; tracks?: { data?: Array<{ id?: unknown }> } };
}

interface Document<D> {
  data?: D;
  included?: Resource[];
}

/** No album or cover: the paste never shows or keeps TIDAL's details, and these find nothing. */
function trackMeta(body: unknown, id: string): TrackMeta | null {
  const { data, included } = (body ?? {}) as Document<Resource>;
  return data?.id === id ? metaOf(data, artistNames(listed(included))) : null;
}

function listed(included: unknown): Resource[] {
  return Array.isArray(included) ? (included as Resource[]) : [];
}

/** The search's track hits in TIDAL's order. A hit without an ISRC is left out: the ISRC is all the search is for. */
function searchHits(body: unknown): Candidate[] {
  const { data, included } = (body ?? {}) as Document<Resource[]>;
  if (!Array.isArray(data)) throw new Error("TIDAL search answer has no data");
  const resources = listed(included);
  const names = artistNames(resources);
  const tracks = new Map(resources.filter((item) => item.type === "tracks").map((item) => [item.id, item]));
  const order = data[0]?.relationships?.tracks?.data;
  return (Array.isArray(order) ? order : []).flatMap((hit) => {
    const track = tracks.get(hit.id);
    const meta = track === undefined ? null : metaOf(track, names);
    if (meta === null || meta.isrc === null || typeof hit.id !== "string") return [];
    return [{ ...meta, providerId: hit.id, url: tidalLinks.canonical(hit.id) }];
  });
}

function artistNames(resources: readonly Resource[]): Map<unknown, string> {
  const names = new Map<unknown, string>();
  for (const item of resources) {
    if (item.type === "artists" && typeof item.attributes?.name === "string") names.set(item.id, item.attributes.name);
  }
  return names;
}

function metaOf(track: Resource, names: ReadonlyMap<unknown, string>): TrackMeta | null {
  const { attributes } = track;
  if (typeof attributes?.title !== "string" || attributes.title.length === 0) return null;
  const related = track.relationships?.artists?.data;
  const artists = (Array.isArray(related) ? related : []).flatMap((artist) => names.get(artist.id) ?? []);
  // Other Apps put the version in the title: "Never Gonna Give You Up (Remastered)".
  const version = text(attributes.version);
  return {
    title: version === null ? attributes.title : `${attributes.title} (${version})`,
    // Joined as Spotify's and Apple Music's artists are.
    artist: artists.join(", "),
    album: null,
    durationMs: durationMs(attributes.duration),
    artworkUrl: null,
    isrc: text(attributes.isrc)?.toUpperCase() ?? null,
    notKept: true,
  };
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** ISO 8601, as TIDAL gives it: `PT3M33S`. */
function durationMs(value: unknown): number | null {
  const parts = typeof value === "string" ? /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(value) : null;
  if (parts === null) return null;
  const [, hours = "0", minutes = "0", seconds = "0"] = parts;
  const ms = Math.round(((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000);
  return ms > 0 ? ms : null;
}

/**
 * By ISRC only, like the MusicBrainz finder, so both give exact links and the first to answer wins
 * (#78): this one, since it is asked at once.
 */
export const tidalFinder: Finder = {
  name: "tidal",
  apps: ["tidal"],
  secrets: TIDAL_SECRETS,
  canRun: (details) => details.isrc !== null,
  async find(details, { tidal, secrets }) {
    const link = await tidal.findByIsrc(details.isrc!, secrets);
    return link === null ? { links: [], details: {} } : { links: [link], details: {} };
  },
};
