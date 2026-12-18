import { anyCase } from "@boppin/paste";
import type { Candidate, TrackMeta } from "../types";

export const DURATION_TOLERANCE_MS = 3000;

// Letters NFKD doesn't decompose.
const LETTER_MAP: Record<string, string> = {
  ß: "ss",
  ø: "o",
  æ: "ae",
  œ: "oe",
  ł: "l",
  đ: "d",
  ð: "d",
  þ: "th",
  ı: "i",
};

// Version notes that describe the same recording in another music app.
const NOISE = anyCase(
  /\b(?:(?:\d{4}\s+)?(?:digital(?:ly)?\s+)?re-?master(?:ed)?(?:\s+(?:version|edition|\d{4}))?|radio\s+(?:edit|version|mix)|single\s+(?:version|edit)|album\s+version|original\s+(?:version|mix)|(?:mono|stereo)(?:\s+(?:version|mix))?|explicit|clean(?:\s+version)?|bonus\s+track|deluxe(?:\s+(?:edition|version))?)\b/u,
);
const FEATURING = anyCase(/^\s*(?:feat\.?|ft\.?|featuring|with)\s/u);

function fold(text: string): string {
  return text
    .normalize("NFKD")
    .replaceAll(/[̀-ͯ]/gu, "")
    .toLowerCase()
    .replaceAll(/[ßøæœłđðþı]/gu, (c) => LETTER_MAP[c] ?? c);
}

function squash(text: string): string {
  return text
    .replaceAll("&", " and ")
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replaceAll(/\s+/gu, " ");
}

const NOISE_ALL = new RegExp(NOISE.source, "gu");
const NOISE_LEFT_OVER = anyCase(/\b(?:version|edition|\d{4})\b/gu);

/** True when `part` says nothing beyond a version note: "2011 Remaster" yes, "Clean Bandit Remix" no. */
function isOnlyNoise(part: string): boolean {
  if (!NOISE.test(part)) return false;
  const rest = part.replaceAll(NOISE_ALL, " ").replaceAll(NOISE_LEFT_OVER, " ");
  return !/[\p{L}\p{N}]/u.test(rest);
}

/** "Radio Edit - feat. X" is noise; "Live - 2011 Remaster" is not, because "Live" names another recording. */
function isNoise(segment: string): boolean {
  const parts = segment.split(/\s+-\s+|[;/]/u).filter((part) => part.trim().length > 0);
  for (const part of parts) {
    // A featuring credit runs to the end of the segment, whatever it contains ("feat. AC/DC").
    if (FEATURING.test(part)) return true;
    if (!isOnlyNoise(part)) return false;
  }
  return parts.length > 0;
}

/**
 * Version notes such as "(Remastered 2011)", "- Radio Edit" or "(feat. X)" go; notes that name a
 * different recording ("(Live)", "(Acoustic)", "(Cake Mix)") stay.
 */
export function normalizeTitle(title: string): string {
  let text = fold(title);
  text = text.replaceAll(/[([]([^()[\]]*)[)\]]/gu, (whole, inner: string) => (isNoise(inner) ? " " : whole));
  for (;;) {
    const cut = text.lastIndexOf(" - ");
    if (cut < 1 || !isNoise(text.slice(cut + 3))) break;
    text = text.slice(0, cut);
  }
  return squash(text);
}

/** Unlike `normalizeTitle`, keeps the original spelling: this is what goes into a music app's search box. */
export function titleForSearch(title: string): string {
  let text = title.replaceAll(/[([]([^()[\]]*)[)\]]/gu, (whole, inner: string) => (isNoise(inner) ? " " : whole));
  for (;;) {
    const cut = text.lastIndexOf(" - ");
    if (cut < 1 || !isNoise(text.slice(cut + 3))) break;
    text = text.slice(0, cut);
  }
  text = text.trim().replaceAll(/\s+/gu, " ");
  return text.length > 0 ? text : title;
}

export function normalizeArtist(artist: string): string {
  return squash(fold(artist));
}

export function splitArtists(artist: string): string[] {
  return fold(artist)
    .split(/\s*(?:,|;|\/|&|\+|\band\b|\bx\b|\bvs\.?|\bfeat\.?|\bft\.?|\bfeaturing\b|\bwith\b)\s*/u)
    .map((name) => squash(name))
    .filter((name) => name.length > 0);
}

/**
 * Music apps credit collaborations differently ("A & B" vs. just "A"), so two credits match when the
 * whole string is equal or when either side's first-named artist appears in the other.
 */
export function artistsMatch(a: string, b: string): boolean {
  const wholeA = normalizeArtist(a);
  const wholeB = normalizeArtist(b);
  if (wholeA.length === 0 || wholeB.length === 0) return false;
  if (wholeA === wholeB) return true;
  const listA = splitArtists(a);
  const listB = splitArtists(b);
  const firstA = listA[0];
  const firstB = listB[0];
  return (
    (firstA !== undefined && (listB.includes(firstA) || wholeB === firstA)) ||
    (firstB !== undefined && (listA.includes(firstB) || wholeA === firstB))
  );
}

export function durationsMatch(aMs: number | null, bMs: number | null): boolean {
  if (aMs === null || bMs === null) return false;
  return Math.abs(aMs - bMs) <= DURATION_TOLERANCE_MS;
}

export function titlesMatch(a: string, b: string): boolean {
  const normA = normalizeTitle(a);
  return normA.length > 0 && normA === normalizeTitle(b);
}

function sameAlbum(a: string | null, b: string | null): boolean {
  return a !== null && b !== null && titlesMatch(a, b);
}

function namesAlbum(details: TrackMeta): boolean {
  return details.album !== null && normalizeTitle(details.album).length > 0;
}

/**
 * The album stands in for the length only where a music app never gives one. It can't tell a live take
 * or a re-recording on the same album from the original: a risk taken by owner decision (#103).
 */
function lengthsOrAlbumsMatch(a: TrackMeta, b: TrackMeta): boolean {
  if (a.durationMs !== null && b.durationMs !== null) return durationsMatch(a.durationMs, b.durationMs);
  const noLengthOnlyByMusicApp = [a, b].every((side) => side.durationMs !== null || side.noLength === true);
  return noLengthOnlyByMusicApp && sameAlbum(a.album, b.album);
}

export function canMatchFuzzily(details: TrackMeta): boolean {
  if (details.artist.length === 0) return false;
  return details.durationMs !== null || (details.noLength === true && namesAlbum(details));
}

export function isFuzzyMatch(source: TrackMeta, candidate: TrackMeta): boolean {
  return (
    titlesMatch(source.title, candidate.title) &&
    artistsMatch(source.artist, candidate.artist) &&
    lengthsOrAlbumsMatch(source, candidate)
  );
}

export function sameLiteralTitle(a: string, b: string): boolean {
  return squash(fold(a)) === squash(fold(b));
}

function rank(source: TrackMeta, candidate: Candidate): [number, number, number, number] {
  return [
    candidate.readable === false ? 1 : 0,
    sameLiteralTitle(candidate.title, source.title) ? 0 : 1,
    sameAlbum(source.album, candidate.album) ? 0 : 1,
    // Without a length on one side there is no closest one: the music app's own order decides.
    source.durationMs === null || candidate.durationMs === null
      ? 0
      : Math.abs(candidate.durationMs - source.durationMs),
  ];
}

/** A fuzzy match that `pickBestMatch` could rank below another only by length. */
export function isFullMatch(source: TrackMeta, candidate: Candidate): boolean {
  const [unplayable, otherTitle, otherAlbum] = rank(source, candidate);
  return (
    isFuzzyMatch(source, candidate) && unplayable === 0 && otherTitle === 0 && (otherAlbum === 0 || !namesAlbum(source))
  );
}

/**
 * Ties go to a playable track, then to the same literal title (so "Song" doesn't pick
 * "Song (Remastered)" when both exist), then to the same album (the release that was shared, not a
 * compilation), then to the closest length, then to the earlier candidate.
 */
export function pickBestMatch<T extends Candidate>(source: TrackMeta, candidates: readonly T[]): T | null {
  let best: T | null = null;
  let bestRank: number[] | null = null;
  for (const candidate of candidates) {
    if (!isFuzzyMatch(source, candidate)) continue;
    const candidateRank = rank(source, candidate);
    if (bestRank === null || compare(candidateRank, bestRank) < 0) {
      best = candidate;
      bestRank = candidateRank;
    }
  }
  return best;
}

function compare(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < a.length; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}
