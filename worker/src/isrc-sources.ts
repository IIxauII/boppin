import { asError } from "./lib/errors";
import { canMatchFuzzily, isFuzzyMatch } from "./lib/normalize";
import type { TrackRef } from "@boppin/paste";
import { asLink } from "./music-apps/music-app-links";
import type { MusicAppId } from "@boppin/catalog";
import type { DeezerLook } from "./music-apps/deezer";
import { canSearchMusicBrainz, searchMusicBrainz } from "./music-apps/musicbrainz";
import { TIDAL_SECRETS, type TidalLook } from "./music-apps/tidal";
import { fillGaps, type FoundDetails } from "./real-links";
import type { NeedsSecrets, SecretValues } from "./secrets";
import type { MusicAppLink } from "@boppin/bop";
import type { Candidate, Fetcher, TrackMeta } from "./types";

/** What a paste without an ISRC gives its sources: the pasted track, and the details its music app gave. */
export interface IsrcAsk {
  readonly track: TrackRef;
  readonly details: TrackMeta;
  /** When the paste stops waiting, in ms since the epoch: a call that would start later isn't made. */
  readonly until: number;
}

/**
 * `isrcs` in preference order, empty for no match. `links` and `details` are whatever else the
 * source learned on the way, kept as a finder's are.
 */
export interface IsrcAnswer {
  readonly isrcs: readonly string[];
  readonly links: readonly MusicAppLink[];
  readonly details: FoundDetails;
}

export interface IsrcsFound extends IsrcAnswer {
  /** True when the source failed, as opposed to answering "no match". */
  readonly failed: boolean;
  readonly calls: number;
}

/** What the chain needs to know of a source to decide whether and when to ask it. */
export interface IsrcSourcePlan {
  readonly name: string;
  /** `by-track`: the pasted music app's own API, asked only for a paste from `musicApp`. `by-name`: a search, kept only through the fuzzy rule. */
  readonly kind: "by-track" | "by-name";
  /** `queued`: its call waits in a line (`src/line.ts`), at the front. */
  readonly wait: "direct" | "queued";
  /** The music app it asks: when it fails and no source finds an ISRC, the paste says a music service isn't answering, not that the song wasn't found. */
  readonly musicApp?: MusicAppId;
}

interface IsrcSourceBase extends IsrcSourcePlan, NeedsSecrets {
  /** Throws when the music app fails. Gives no ISRC for details it can't search on. */
  readonly find: (ask: IsrcAsk, tools: IsrcTools) => Promise<IsrcAnswer>;
}

export interface DirectIsrcSource extends IsrcSourceBase {
  readonly wait: "direct";
}

export interface QueuedIsrcSource extends IsrcSourceBase {
  readonly wait: "queued";
  /** The queued finder whose line its call waits in: they share the route's limit. */
  readonly line: string;
  /** Made by the line's object for `tools.line`. Throws when the call fails. */
  readonly inLine: (details: TrackMeta, fetcher: Fetcher) => Promise<readonly string[]>;
}

export type IsrcSource = DirectIsrcSource | QueuedIsrcSource;

/** Requests through `deezer`, `tidal`, `fetcher` and `line` are counted. */
export interface IsrcTools {
  readonly deezer: DeezerLook;
  /** Holds the Tidal finder's token. */
  readonly tidal: TidalLook;
  readonly fetcher: Fetcher;
  /** The source's own, by the names it gave. */
  readonly secrets: SecretValues;
  /** A queued source's `inLine`, waited for at the front of its line. Throws when the call fails. */
  readonly line: (details: TrackMeta) => Promise<readonly string[]>;
}

const NO_ISRC: IsrcAnswer = { isrcs: [], links: [], details: {} };

/** A track Deezer's search matched gives its one ISRC, and the Deezer link and details the Deezer finder would. */
const deezerSearch: DirectIsrcSource = {
  name: "deezer",
  kind: "by-name",
  wait: "direct",
  musicApp: "deezer",
  secrets: [],
  async find({ details }, { deezer }) {
    if (!canMatchFuzzily(details)) return NO_ISRC;
    const found = await deezer.findRealLink(details);
    if (found === null) return NO_ISRC;
    return {
      isrcs: found.details.isrc === undefined || found.details.isrc === null ? [] : [found.details.isrc],
      links: [found.link],
      details: found.details,
    };
  },
};

/**
 * Ahead of MusicBrainz (#78): it answers most of Deezer's misses without the line, and is a second
 * direct source should Deezer stop answering keyless calls. It keeps only the ISRC: the Tidal
 * finder then finds TIDAL's link by it.
 */
const tidalSearch: DirectIsrcSource = {
  name: "tidal",
  kind: "by-name",
  wait: "direct",
  musicApp: "tidal",
  secrets: TIDAL_SECRETS,
  async find({ details }, { tidal, secrets }) {
    const isrc = await tidal.searchIsrc(details, secrets);
    return isrc === null ? NO_ISRC : { ...NO_ISRC, isrcs: [isrc] };
  },
};

/** Its call shares the MusicBrainz finder's line: MusicBrainz allows one call a second per application. */
const musicBrainzSearch: QueuedIsrcSource = {
  name: "musicbrainz",
  kind: "by-name",
  wait: "queued",
  line: "musicbrainz",
  secrets: [],
  inLine: searchMusicBrainz,
  async find({ details }, { deezer, line }) {
    if (!canSearchMusicBrainz(details)) return NO_ISRC;
    return confirmOnDeezer(await line(details), details, deezer);
  },
};

/**
 * Every ISRC source boppin has. Nothing runs from this list as it is: each `env` gives its own,
 * through `switchedOn` (`src/secrets.ts`), without the sources whose secrets aren't set. Asked in
 * the order `askIsrcSources` gives, this list's order within each step.
 */
export const ISRC_SOURCES: readonly IsrcSource[] = [deezerSearch, tidalSearch, musicBrainzSearch];

export function queuedIsrcSources(sources: readonly IsrcSource[]): QueuedIsrcSource[] {
  return sources.filter((source): source is QueuedIsrcSource => source.wait === "queued");
}

/** How many of a recording's ISRCs are tried on Deezer: each is a call while the paste waits. */
const MOST_CONFIRMED = 3;

/**
 * A recording on MusicBrainz often lists several ISRCs, some of them another song's. Each kept one
 * is one Deezer answers with a match of the paste. With none, a lone ISRC is kept unchecked, unless
 * Deezer's track for it is another song. A check that fails counts as no answer; when it leaves
 * several ISRCs unchecked, the source fails rather than misses.
 *
 * The first confirmed track gives Deezer's link even when it can't be played in Germany: Deezer's
 * search found no match before this source was asked, so the Deezer finder would store that same
 * track, after a second search.
 */
async function confirmOnDeezer(listed: readonly string[], details: TrackMeta, deezer: DeezerLook): Promise<IsrcAnswer> {
  const confirmed: { readonly isrc: string; readonly link: MusicAppLink | null; readonly details: FoundDetails }[] = [];
  let contradicted = false;
  let unchecked: Error | null = null;
  for (const isrc of listed.slice(0, MOST_CONFIRMED)) {
    let song: Candidate | null;
    try {
      song = await deezer.byIsrc(isrc);
    } catch (error) {
      unchecked = asError(error);
      continue;
    }
    if (song === null) continue;
    if (!isFuzzyMatch(details, song)) {
      contradicted = true;
      continue;
    }
    const { title, artist, album, durationMs, artworkUrl } = song;
    confirmed.push({
      isrc,
      link: asLink("deezer", song, "isrc"),
      details: { isrc, title, artist, album, durationMs, artworkUrl },
    });
  }
  const [first] = confirmed;
  if (first !== undefined)
    return {
      isrcs: confirmed.map((one) => one.isrc),
      links: first.link === null ? [] : [first.link],
      details: first.details,
    };
  if (listed.length === 1) return contradicted ? NO_ISRC : { ...NO_ISRC, isrcs: [...listed] };
  if (unchecked !== null) throw unchecked;
  return NO_ISRC;
}

/** A wait of 3 s at most for the whole chain: a person is looking at the paste box. */
export const ISRC_WAIT_MS = 3000;

export type FindIsrcs = (source: string, ask: IsrcAsk) => Promise<IsrcsFound>;

export interface IsrcChain extends IsrcAnswer {
  readonly failed: boolean;
  /** True when a source tied to a music app failed, so a miss is a music app not answering. */
  readonly musicAppFailed: boolean;
  /** True when the wait ran out before a source found an ISRC. */
  readonly ranOut: boolean;
}

/**
 * Asks the sources one at a time, by track first, then by name directly, then through a line, and
 * stops at the first that gives an ISRC. A source still asking when `waitMs` runs out ends the
 * chain as a miss. The answers' links and details merge in the order they were asked.
 */
export async function askIsrcSources(
  paste: Omit<IsrcAsk, "until">,
  sources: readonly IsrcSourcePlan[],
  findIsrcs: FindIsrcs,
  waitMs = ISRC_WAIT_MS,
): Promise<IsrcChain> {
  const until = Date.now() + waitMs;
  const ask: IsrcAsk = { ...paste, until };
  const answers: IsrcsFound[] = [];
  let musicAppFailed = false;
  let ranOut = false;
  for (const source of askingOrder(sources, ask.track)) {
    const answer = await within(until - Date.now(), findIsrcs(source.name, ask));
    if (answer === null) {
      ranOut = true;
      break;
    }
    answers.push(answer);
    if (answer.failed && source.musicApp !== undefined) musicAppFailed = true;
    if (answer.isrcs.length > 0) break;
  }
  return {
    isrcs: [...new Set(answers.at(-1)?.isrcs ?? [])],
    links: answers.flatMap((answer) => answer.links),
    details: answers.reduce<FoundDetails>((merged, answer) => fillGaps(merged, answer.details), {}),
    failed: answers.some((answer) => answer.failed),
    musicAppFailed,
    ranOut,
  };
}

function askingOrder<T extends IsrcSourcePlan>(sources: readonly T[], track: TrackRef): T[] {
  const step = (source: IsrcSourcePlan) => (source.wait === "queued" ? 2 : source.kind === "by-track" ? 0 : 1);
  return sources
    .filter((source) => source.kind !== "by-track" || source.musicApp === track.musicApp)
    .toSorted((a, b) => step(a) - step(b));
}

/** Null when `ms` runs out first. */
async function within<T>(ms: number, pending: Promise<T>): Promise<T | null> {
  if (ms <= 0) return null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const ranOut = new Promise<null>((resolve) => {
    timer = setTimeout(resolve, ms, null);
  });
  try {
    return await Promise.race([pending, ranOut]);
  } finally {
    clearTimeout(timer);
  }
}
