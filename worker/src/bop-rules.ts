/** The bop rules that need nothing but the bop: no storage, no music app. */
import { CATALOG, onArtworkHost, type MusicAppId } from "@boppin/catalog";
import { isRealMatch, type Bop, type MusicAppLink, type Recording } from "@boppin/bop";
import { searchLink } from "./music-apps/music-app-links";
import type { FoundDetails } from "./real-links";
import type { TrackMeta } from "./types";

const RECHECK_AFTER_MS = 24 * 60 * 60 * 1000;
const RETRY_AFTER_FAILURE_MS = 10 * 60 * 1000;

export interface RecheckAsk {
  readonly musicApps: readonly MusicAppId[];
  readonly details: TrackMeta;
}

export function realLinksByMusicApp(links: readonly MusicAppLink[]): Map<MusicAppId, MusicAppLink> {
  const real = new Map<MusicAppId, MusicAppLink>();
  for (const link of links) {
    if (isRealMatch(link.match) && !real.has(link.musicApp)) real.set(link.musicApp, link);
  }
  return real;
}

function missingMusicApps(bop: Bop): MusicAppId[] {
  const real = realLinksByMusicApp(bop.links);
  return CATALOG.map((musicApp) => musicApp.id).filter((musicApp) => !real.has(musicApp));
}

export function recheckAsk(bop: Bop, source: TrackMeta | null): RecheckAsk {
  const { title, artist, album, durationMs, artworkUrl } = source ?? bop.recording;
  return {
    musicApps: missingMusicApps(bop),
    details: { title, artist, album, durationMs, artworkUrl, isrc: bop.recording.isrc },
  };
}

/** `covered` are the music apps some finder covers. */
export function isDue(bop: Bop, covered: ReadonlySet<MusicAppId>, now: number): boolean {
  return (
    missingMusicApps(bop).some((musicApp) => covered.has(musicApp)) && bop.recording.checkedAt <= dueIfCheckedBy(now)
  );
}

export function dueIfCheckedBy(now: number): number {
  return now - RECHECK_AFTER_MS;
}

/** A failed look is backdated so it falls due after the short wait, not a full day. */
export function checkedAt(failed: boolean, now: number): number {
  return failed ? dueIfCheckedBy(now) + RETRY_AFTER_FAILURE_MS : now;
}

export function withSearchLinks(recording: Recording, links: readonly MusicAppLink[]): Bop {
  const real = realLinksByMusicApp(links);
  return {
    recording,
    links: CATALOG.map((musicApp) => real.get(musicApp.id) ?? searchLink(musicApp.id, recording)),
  };
}

type BopDetails = Omit<Recording, "id" | "createdAt" | "checkedAt">;

/**
 * Of `notKept` details only the ISRC stays. A paste makes a new bop from them only with a
 * found title; a join keeps the bop's own details.
 */
export function bopDetails(source: TrackMeta, found: FoundDetails): BopDetails {
  const kept: TrackMeta = source.notKept
    ? { title: found.title ?? "", artist: "", album: null, durationMs: null, artworkUrl: null, isrc: source.isrc }
    : source;
  return {
    isrc: kept.isrc ?? found.isrc ?? null,
    title: kept.title,
    artist: kept.artist.length > 0 ? kept.artist : (found.artist ?? ""),
    album: kept.album ?? found.album ?? null,
    durationMs: kept.durationMs ?? found.durationMs ?? null,
    artworkUrl: safeArtwork(kept.artworkUrl) ?? safeArtwork(found.artworkUrl ?? null),
  };
}

function safeArtwork(url: string | null): string | null {
  return url !== null && onArtworkHost(url) ? new URL(url).toString() : null;
}
