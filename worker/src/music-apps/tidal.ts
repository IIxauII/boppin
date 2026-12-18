/** How boppin reaches TIDAL: its official API (`tidal-api.ts`). */
import { AnsweredError, ThrottledError, musicAppNotAnswering, noSongAt } from "../lib/errors";
import { type TrackOf, tidalLinks } from "@boppin/paste";
import { isoDurationMs } from "../lib/http";
import { field, list, text } from "../lib/json";
import { canMatchFuzzily, pickBestMatch, titleForSearch } from "../lib/normalize";
import type { Finder } from "../real-links";
import type { SecretValues } from "../secrets";
import type { MusicAppLink } from "@boppin/bop";
import type { Candidate, Fetcher, TrackMeta } from "../types";
import { TidalApi, type TidalAccessDeps } from "./tidal-api";
import { onMusicAppHost } from "@boppin/catalog";

export const TIDAL_SECRETS = ["TIDAL_CLIENT_ID", "TIDAL_CLIENT_SECRET"] as const;

const COUNTRY = "DE";
const MAX_QUERY_LENGTH = 256;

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
  const api = new TidalApi(deps);
  return {
    forLook: (fetcher) => ({
      async findByIsrc(isrc, secrets) {
        const path = `/tracks?filter[isrc]=${encodeURIComponent(isrc)}&countryCode=${COUNTRY}`;
        return mostPopular(await api.ask(fetcher, secrets, { path, label: "TIDAL tracks", patient: true }), isrc);
      },

      async searchIsrc(details, secrets) {
        if (!canMatchFuzzily(details)) return null;
        // In the order #88 measured: both of its Deezer misses were TIDAL's first hit.
        const words = Array.from(`${titleForSearch(details.title)} ${details.artist}`.trim());
        // TIDAL refuses a longer query with a 400; the title comes first, so a long artist list is cut.
        const query = encodeURIComponent(words.slice(0, MAX_QUERY_LENGTH).join(""));
        const path = `/searchResults?filter[query]=${query}&countryCode=${COUNTRY}&include=tracks,tracks.artists`;
        const hits = searchHits(await api.ask(fetcher, secrets, { path, label: "TIDAL search", patient: false }));
        return pickBestMatch(details, hits)?.isrc ?? null;
      },

      async source(track, secrets) {
        const path = `/tracks/${encodeURIComponent(track.id)}?countryCode=${COUNTRY}&include=artists`;
        const asked = api.ask(fetcher, secrets, { path, label: "TIDAL track", patient: true });
        const meta = trackMeta(await asked.catch(refuseTrack), track.id);
        if (meta === null) throw new Error(`TIDAL's answer for track ${track.id} changed shape`);
        return {
          meta,
          link: { musicApp: "tidal", trackId: track.id, url: tidalLinks.canonical(track.id), match: "source" },
        };
      },
    }),
  };
}

/** A pasted track TIDAL lacks, or doesn't answer for, is a Refusal. */
function refuseTrack(error: unknown): never {
  if (error instanceof AnsweredError && error.status === 404) throw noSongAt("tidal");
  if (error instanceof ThrottledError || (error instanceof AnsweredError && error.status >= 500))
    throw musicAppNotAnswering();
  throw error;
}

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
