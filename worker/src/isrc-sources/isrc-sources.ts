import { asError } from "../http/errors";
import { canMatchFuzzily, isFuzzyMatch } from "../matching/normalize";
import type { TrackRef } from "@boppin/paste";
import { asLink } from "../music-apps/music-app-links";
import type { MusicAppId } from "@boppin/catalog";
import type { DeezerLook } from "../music-apps/deezer";
import { canSearchMusicBrainz, searchMusicBrainz } from "../music-apps/musicbrainz";
import { TIDAL_SECRETS, type TidalLook } from "../music-apps/tidal/tidal";
import { fillGaps } from "../finders/real-links";
import type { FoundDetails } from "../music-apps/finder-types";
import type { NeedsSecrets, SecretValues } from "../lib/secrets";
import type { MusicAppLink } from "@boppin/bop";
import type { Candidate, Fetcher, TrackMeta } from "../lib/types";

export interface IsrcAsk {
  readonly track: TrackRef;
  readonly details: TrackMeta;
  /** In ms since the epoch. */
  readonly until: number;
}

export interface IsrcAnswer {
  readonly isrcs: readonly string[];
  readonly links: readonly MusicAppLink[];
  readonly details: FoundDetails;
}

export interface IsrcsFound extends IsrcAnswer {
  readonly failed: boolean;
  readonly calls: number;
}

export interface IsrcSourcePlan {
  readonly name: string;
  readonly kind: "by-track" | "by-name";
  readonly wait: "direct" | "queued";
  readonly musicApp?: MusicAppId;
}

interface IsrcSourceBase extends IsrcSourcePlan, NeedsSecrets {
  readonly find: (ask: IsrcAsk, tools: IsrcTools) => Promise<IsrcAnswer>;
}

export interface DirectIsrcSource extends IsrcSourceBase {
  readonly wait: "direct";
}

export interface QueuedIsrcSource extends IsrcSourceBase {
  readonly wait: "queued";
  readonly line: string;
  readonly inLine: (details: TrackMeta, fetcher: Fetcher) => Promise<readonly string[]>;
}

export type IsrcSource = DirectIsrcSource | QueuedIsrcSource;

export interface IsrcTools {
  readonly deezer: DeezerLook;
  readonly tidal: TidalLook;
  readonly fetcher: Fetcher;
  readonly secrets: SecretValues;
  readonly line: (details: TrackMeta) => Promise<readonly string[]>;
}

const NO_ISRC: IsrcAnswer = { isrcs: [], links: [], details: {} };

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

/** Answers most of Deezer's misses without a wait in MusicBrainz's line. */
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

/** MusicBrainz's limit is per application, so this shares its finder's line. */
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

export const ISRC_SOURCES: readonly IsrcSource[] = [deezerSearch, tidalSearch, musicBrainzSearch];

export function queuedIsrcSources(sources: readonly IsrcSource[]): QueuedIsrcSource[] {
  return sources.filter((source): source is QueuedIsrcSource => source.wait === "queued");
}

const MOST_CONFIRMED = 3;

/** A recording on MusicBrainz often lists several ISRCs, some of them another song's. */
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
      // Kept even when it can't be played in Germany: Deezer's search found no match before this source was asked, so
      // the Deezer finder would store this same track, after a second search.
      links: first.link === null ? [] : [first.link],
      details: first.details,
    };
  if (listed.length === 1) return contradicted ? NO_ISRC : { ...NO_ISRC, isrcs: [...listed] };
  if (unchecked !== null) throw unchecked;
  return NO_ISRC;
}

export const ISRC_WAIT_MS = 3000;

export type FindIsrcs = (source: string, ask: IsrcAsk) => Promise<IsrcsFound>;

export interface IsrcChain extends IsrcAnswer {
  readonly failed: boolean;
  readonly musicAppFailed: boolean;
  readonly ranOut: boolean;
}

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
