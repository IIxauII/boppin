/** How boppin reaches Apple Music: the iTunes Search/Lookup API while it isn't throttling us, else Apple's public pages. */
import { noSongAt } from "../lib/errors";
import type { TrackOf } from "@boppin/paste";
import type { Log } from "../lib/log";
import {
  artistsMatch,
  canMatchFuzzily,
  isFullMatch,
  isFuzzyMatch,
  pickBestMatch,
  sameLiteralTitle,
  titleForSearch,
  titlesMatch,
} from "../lib/normalize";
import type { Finder } from "../real-links";
import type { MusicAppLink } from "@boppin/bop";
import type { Candidate, Fetcher, TrackMeta } from "../types";
import { applePagesInProcess, songPageUrl, type ApplePages } from "./apple-pages";
import { itunesLookup, itunesSearch, throughGate, type ItunesGate, type ViaItunes } from "./itunes";
import { asLink } from "./music-app-links";

/** Storefront for lookups that don't come with one: the German catalogue. */
const DEFAULT_STOREFRONT = "de";

const MAX_PAGE_CHECKS = 3;

export interface AppleAccessDeps {
  readonly gate: ItunesGate;
  /** Production passes `applePagesOverBinding`, so each page read is an invocation of its own; omitted, pages are read in-process. */
  readonly pages?: ApplePages | undefined;
  readonly now: () => number;
  readonly log: Log;
}

/** Built per invocation: pages over the STEPS binding need `this.env`, which exists only inside one. */
export function appleAccess(deps: AppleAccessDeps): AppleAccess {
  const viaItunes = throughGate(deps);
  return {
    forLook(fetcher, count) {
      const reach: Reach = { fetcher, viaItunes, pages: pagesForLook(deps.pages, fetcher, count) };
      return {
        source: (track) => pastedSong(reach, track),
        findRealLink: (details) => findRealLink(reach, details),
      };
    },
  };
}

/** The ways one look reaches Apple Music. */
interface Reach {
  readonly fetcher: Fetcher;
  readonly viaItunes: ViaItunes;
  readonly pages: ApplePages;
}

/**
 * Pages read elsewhere bypass the look's fetcher, so each is counted here, before it starts: a read
 * that fails was still a request.
 */
function pagesForLook(elsewhere: ApplePages | undefined, fetcher: Fetcher, count: () => void): ApplePages {
  if (elsewhere === undefined) return applePagesInProcess(fetcher);
  return {
    search: (term, storefront) => (count(), elsewhere.search(term, storefront)),
    song: (id, storefront) => (count(), elsewhere.song(id, storefront)),
  };
}

async function pastedSong(
  { fetcher, viaItunes, pages }: Reach,
  { id, storefront }: TrackOf<"apple">,
): Promise<{ meta: TrackMeta; link: MusicAppLink }> {
  const country = storefront ?? DEFAULT_STOREFRONT;
  const looked = await viaItunes(() => itunesLookup(fetcher, id, country));
  // Lookup may answer with no result or another track's: not a failure, so the song page answers without a log.
  const found = looked.ok ? looked.value.find((candidate) => candidate.trackId === id) : undefined;
  const song = found ?? (await pages.song(id, country));
  if (song === null) throw noSongAt("apple");
  // The pasted link itself is the fallback: its ID was validated by the parser.
  const link = asLink("apple", song, "source") ?? {
    musicApp: "apple",
    trackId: id,
    url: songPageUrl(id, country),
    match: "source",
  };
  return { meta: song, link };
}

async function findRealLink({ fetcher, viaItunes, pages }: Reach, details: TrackMeta): Promise<MusicAppLink | null> {
  const searched = await viaItunes(() => itunesSearch(fetcher, searchTerm(details), DEFAULT_STOREFRONT));
  const match = searched.ok
    ? pickBestMatch(details, searched.value)
    : await matchViaPages(pages, details, DEFAULT_STOREFRONT);
  return match === null ? null : asLink("apple", match, "fuzzy");
}

export interface AppleAccess {
  /** `count` is called once per page read elsewhere, which `fetcher` never sees. */
  readonly forLook: (fetcher: Fetcher, count: () => void) => AppleLook;
}

/** A failed page read rejects the whole call: no next hit, no retry, no gate change. */
export interface AppleLook {
  readonly source: (track: TrackOf<"apple">) => Promise<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>;
  readonly findRealLink: (details: TrackMeta) => Promise<MusicAppLink | null>;
}

/** Search rows carry no album or length, so those come from each hit's own song page, read as few as the ranking allows. */
async function matchViaPages(pages: ApplePages, source: TrackMeta, storefront: string): Promise<Candidate | null> {
  const hits = await pages.search(searchTerm(source), storefront);
  const plausible = hits.filter(
    (hit) => titlesMatch(source.title, hit.title) && artistsMatch(source.artist, hit.artist),
  );
  // Hits carry their titles, so the same literal title goes first at no cost; search order holds within each group.
  const literal = plausible.filter((hit) => sameLiteralTitle(source.title, hit.title));
  const ordered = [...literal, ...plausible.filter((hit) => !literal.includes(hit))].slice(0, MAX_PAGE_CHECKS);
  // One page at a time, stopping at a fit nothing could beat but by length; otherwise rank every fit read.
  const fits: Candidate[] = [];
  for (const hit of ordered) {
    const song = await pages.song(hit.trackId, storefront);
    if (song === null || !isFuzzyMatch(source, song)) continue;
    const fit = { ...song, url: hit.url };
    if (isFullMatch(source, fit)) return fit;
    fits.push(fit);
  }
  return pickBestMatch(source, fits);
}

function searchTerm(source: TrackMeta): string {
  return `${source.artist} ${titleForSearch(source.title)}`.trim();
}

export const appleFinder: Finder = {
  name: "apple",
  musicApps: ["apple"],
  secrets: [],
  canRun: canMatchFuzzily,
  async find(details, { apple }) {
    const link = await apple.findRealLink(details);
    return link === null ? { links: [], details: {} } : { links: [link], details: {} };
  },
};
