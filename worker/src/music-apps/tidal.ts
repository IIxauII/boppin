/** How boppin reaches TIDAL: its official API, with a client-credentials token. */
import { AnsweredError, ThrottledError, musicAppNotAnswering, noSongAt } from "../lib/errors";
import { type TrackOf, tidalLinks } from "@boppin/paste";
import { ask, isoDurationMs, type Answer } from "../lib/http";
import { field, list, text } from "../lib/json";
import { canMatchFuzzily, pickBestMatch, titleForSearch } from "../lib/normalize";
import type { Finder } from "../real-links";
import type { SecretValues } from "../secrets";
import type { MusicAppLink } from "@boppin/bop";
import type { Candidate, Fetcher, SharedCache, TrackMeta } from "../types";
import { onMusicAppHost } from "@boppin/catalog";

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
  readonly now: () => number;
  readonly sharedCache: () => SharedCache | null;
  readonly sleep?: (ms: number) => Promise<void>;
}

/** Built once per isolate, so its token outlives the invocation that fetched it. */
export interface TidalAccess {
  readonly forLook: (fetcher: Fetcher) => TidalLook;
}

export interface TidalLook {
  /** The most popular of TIDAL's tracks with the ISRC, or null when TIDAL has none. Throws when TIDAL fails. */
  readonly findByIsrc: (isrc: string, secrets: SecretValues) => Promise<MusicAppLink | null>;
  /**
   * The ISRC of the search hit the fuzzy rule takes for `details`, or null. A paste is waiting, so
   * a refused call isn't sent again: it throws ThrottledError at once. Throws when TIDAL fails.
   */
  readonly searchIsrc: (details: TrackMeta, secrets: SecretValues) => Promise<string | null>;
  /**
   * A pasted track's details, marked `notKept`: TIDAL's Developer Terms (v3.0) allow only
   * "temporary caching" of its metadata and cover art, so they serve to find the song on another
   * music app (#95). Throws a Refusal when TIDAL lacks the track or doesn't answer.
   */
  readonly source: (
    track: TrackOf<"tidal">,
    secrets: SecretValues,
  ) => Promise<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>;
}

export function tidalAccess(deps: TidalAccessDeps): TidalAccess {
  let held: Token | null = null;
  const sleep = deps.sleep ?? ((ms: number) => scheduler.wait(ms));

  async function token(
    fetcher: Fetcher,
    secrets: SecretValues,
    options: { readonly fetchNew: boolean; readonly patient: boolean },
  ): Promise<{ value: string; fetchedNow: boolean }> {
    const clientId = secrets.TIDAL_CLIENT_ID ?? "";
    if (!options.fetchNew) {
      if (held !== null && held.clientId === clientId && held.expiresAt > deps.now())
        return { value: held.value, fetchedNow: false };
      const mirrored = await readMirror(clientId);
      if (mirrored !== null) {
        held = mirrored;
        return { value: held.value, fetchedNow: false };
      }
    }
    const credentials = btoa(`${clientId}:${secrets.TIDAL_CLIENT_SECRET ?? ""}`);
    const answered = await waitingOutOneRefusal(
      () =>
        ask(fetcher, TOKEN_URL, {
          label: "TIDAL token",
          read: "json",
          headers: { Authorization: `Basic ${credentials}` },
          form: { grant_type: "client_credentials" },
          refuses: [429],
        }),
      options.patient,
    );
    const value = field(answered, "access_token");
    const expiresIn = field(answered, "expires_in");
    if (typeof value !== "string" || typeof expiresIn !== "number")
      throw new TypeError("TIDAL token answer has no token");
    held = { clientId, value, expiresAt: deps.now() + expiresIn * 1000 - TOKEN_MARGIN_MS };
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
      if (!patient || tries === 2 || answer.retryAfterSeconds > MAX_WAIT_SECONDS)
        throw new ThrottledError("TIDAL", answer.status, answer.retryAfterSeconds);
      await sleep(answer.retryAfterSeconds * 1000);
    }
  }

  // The mirror is an optimisation: without it, each fresh isolate fetches a token of its own.
  async function readMirror(clientId: string): Promise<Token | null> {
    try {
      const cached = await deps.sharedCache()?.match(mirrorKey(clientId));
      if (cached === undefined) return null;
      const { value, expiresAt } = await cached.json<Partial<Token>>();
      return typeof value === "string" && typeof expiresAt === "number" && expiresAt > deps.now()
        ? { clientId, value, expiresAt }
        : null;
    } catch {
      return null;
    }
  }

  async function writeMirror(fresh: Token): Promise<void> {
    const maxAge = Math.floor((fresh.expiresAt - deps.now()) / 1000);
    try {
      const body = JSON.stringify({ value: fresh.value, expiresAt: fresh.expiresAt });
      await deps
        .sharedCache()
        ?.put(mirrorKey(fresh.clientId), new Response(body, { headers: { "Cache-Control": `max-age=${maxAge}` } }));
    } catch {
      // See readMirror.
    }
  }

  async function askWithToken(
    fetcher: Fetcher,
    secrets: SecretValues,
    url: string,
    label: string,
    { patient = true }: { readonly patient?: boolean } = {},
  ): Promise<unknown> {
    const send = (bearer: string) =>
      waitingOutOneRefusal(
        () =>
          ask(fetcher, url, {
            label,
            read: "json",
            headers: { Authorization: `Bearer ${bearer}`, Accept: "application/vnd.api+json" },
            refuses: [429],
          }),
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
          if (error instanceof AnsweredError && error.status === 404) throw noSongAt("tidal");
          if (error instanceof ThrottledError || (error instanceof AnsweredError && error.status >= 500))
            throw musicAppNotAnswering();
          throw error;
        }
        const meta = trackMeta(body, track.id);
        if (meta === null) throw new Error(`TIDAL's answer for track ${track.id} changed shape`);
        return {
          meta,
          link: { musicApp: "tidal", trackId: track.id, url: tidalLinks.canonical(track.id), match: "source" },
        };
      },
    }),
  };
}

interface Token {
  /** A token belongs to the client it was fetched for: a changed secret mustn't keep the old one. */
  readonly clientId: string;
  readonly value: string;
  readonly expiresAt: number;
}

const mirrorKey = (clientId: string): string => `https://tidal.boppin.invalid/token/${encodeURIComponent(clientId)}`;

/** One ISRC is on the original and on every compilation that carries it: the original is by far the most popular (#88). */
function mostPopular(body: unknown, isrc: string): MusicAppLink | null {
  const data = field(body, "data");
  if (!Array.isArray(data)) throw new TypeError("TIDAL tracks answer has no data");
  let best: { link: MusicAppLink; popularity: number } | null = null;
  for (const track of list(data)) {
    const id = field(track, "id");
    const attributes = field(track, "attributes");
    if (typeof id !== "string" || text(field(attributes, "isrc"))?.toUpperCase() !== isrc.toUpperCase()) continue;
    const shared = list(field(attributes, "externalLinks")).find(
      (external) => field(external, "meta", "type") === "TIDAL_SHARING",
    );
    const href = field(shared, "href");
    if (typeof href !== "string") continue;
    const link: MusicAppLink = { musicApp: "tidal", trackId: id, url: href, match: "isrc" };
    if (!onMusicAppHost(link)) continue;
    const popularity = field(attributes, "popularity");
    const rank = typeof popularity === "number" ? popularity : 0;
    if (best === null || rank > best.popularity) best = { link, popularity: rank };
  }
  return best?.link ?? null;
}

/** No album or cover: the paste never shows or keeps TIDAL's details, and these find nothing. */
function trackMeta(body: unknown, id: string): TrackMeta | null {
  const track = field(body, "data");
  return field(track, "id") === id ? metaOf(track, artistNames(list(field(body, "included")))) : null;
}

/** The search's track hits in TIDAL's order. A hit without an ISRC is left out: the ISRC is all the search is for. */
function searchHits(body: unknown): Candidate[] {
  const data = field(body, "data");
  if (!Array.isArray(data)) throw new TypeError("TIDAL search answer has no data");
  const resources = list(field(body, "included"));
  const names = artistNames(resources);
  const tracks = new Map(
    resources.filter((item) => field(item, "type") === "tracks").map((item) => [field(item, "id"), item]),
  );
  return list(field(data, "0", "relationships", "tracks", "data")).flatMap((hit) => {
    const id = field(hit, "id");
    const meta = metaOf(tracks.get(id), names);
    if (meta === null || meta.isrc === null || typeof id !== "string") return [];
    return [{ ...meta, trackId: id, url: tidalLinks.canonical(id) }];
  });
}

function artistNames(resources: readonly unknown[]): Map<unknown, string> {
  const names = new Map<unknown, string>();
  for (const item of resources) {
    const name = field(item, "attributes", "name");
    if (field(item, "type") === "artists" && typeof name === "string") names.set(field(item, "id"), name);
  }
  return names;
}

function metaOf(track: unknown, names: ReadonlyMap<unknown, string>): TrackMeta | null {
  const attributes = field(track, "attributes");
  const title = text(field(attributes, "title"));
  if (title === null) return null;
  const artists = list(field(track, "relationships", "artists", "data")).flatMap(
    (artist) => names.get(field(artist, "id")) ?? [],
  );
  // Other music apps put the version in the title: "Never Gonna Give You Up (Remastered)".
  const version = text(field(attributes, "version"));
  return {
    title: version === null ? title : `${title} (${version})`,
    // Joined as Spotify's and Apple Music's artists are.
    artist: artists.join(", "),
    album: null,
    durationMs: durationMs(field(attributes, "duration")),
    artworkUrl: null,
    isrc: text(field(attributes, "isrc"))?.toUpperCase() ?? null,
    notKept: true,
  };
}

/** ISO 8601, as TIDAL gives it: `PT3M33S`. */
function durationMs(value: unknown): number | null {
  const ms = isoDurationMs(value);
  return ms !== null && ms > 0 ? ms : null;
}

/**
 * By ISRC only, like the MusicBrainz finder, so both give exact links and the first to answer wins
 * (#78): this one, since it is asked at once.
 */
export const tidalFinder: Finder = {
  name: "tidal",
  musicApps: ["tidal"],
  secrets: TIDAL_SECRETS,
  canRun: (details) => details.isrc !== null,
  async find(details, { tidal, secrets }) {
    const link = details.isrc === null ? null : await tidal.findByIsrc(details.isrc, secrets);
    return link === null ? { links: [], details: {} } : { links: [link], details: {} };
  },
};
