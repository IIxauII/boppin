import { noSongAt } from "../../http/errors";
import type { TrackOf } from "@boppin/paste";
import type { Log } from "../../lib/log";
import {
  artistsMatch,
  canMatchFuzzily,
  isFullMatch,
  isFuzzyMatch,
  pickBestMatch,
  sameLiteralTitle,
  titleForSearch,
  titlesMatch,
} from "../../matching/normalize";
import type { Finder } from "../finder-types";
import type { MusicAppLink } from "@boppin/bop";
import type { Candidate, Fetcher, TrackMeta } from "../../lib/types";
import { applePagesInProcess, songPageUrl, type ApplePages } from "./apple-pages";
import { itunesLookup, itunesSearch, throughGate, type ItunesGate, type ViaItunes } from "./itunes";
import { asLink } from "../music-app-links";

const DEFAULT_STOREFRONT = "de";

const MAX_PAGE_CHECKS = 3;

export interface AppleAccessDeps {
  readonly gate: ItunesGate;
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

interface Reach {
  readonly fetcher: Fetcher;
  readonly viaItunes: ViaItunes;
  readonly pages: ApplePages;
}

/** Pages read elsewhere bypass the look's counting fetcher, so each is counted here. */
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
  // The lookup can answer with another track's result.
  const found = looked.ok ? looked.value.find((candidate) => candidate.trackId === id) : undefined;
  const song = found ?? (await pages.song(id, country));
  if (song === null) throw noSongAt("apple");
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
  readonly forLook: (fetcher: Fetcher, count: () => void) => AppleLook;
}

export interface AppleLook {
  readonly source: (track: TrackOf<"apple">) => Promise<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>;
  readonly findRealLink: (details: TrackMeta) => Promise<MusicAppLink | null>;
}

/** Search hits carry no album or length, so those come from each hit's own song page. */
async function matchViaPages(pages: ApplePages, source: TrackMeta, storefront: string): Promise<Candidate | null> {
  const hits = await pages.search(searchTerm(source), storefront);
  const plausible = hits.filter(
    (hit) => titlesMatch(source.title, hit.title) && artistsMatch(source.artist, hit.artist),
  );
  const literal = plausible.filter((hit) => sameLiteralTitle(source.title, hit.title));
  const ordered = [...literal, ...plausible.filter((hit) => !literal.includes(hit))].slice(0, MAX_PAGE_CHECKS);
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
