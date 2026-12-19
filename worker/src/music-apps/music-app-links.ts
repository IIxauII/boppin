import { CATALOG, onMusicAppHost, type MusicAppId } from "@boppin/catalog";
import { titleForSearch } from "../matching/normalize";
import type { MatchKind, MusicAppLink } from "@boppin/bop";
import type { Candidate, TrackMeta } from "../lib/types";

export function searchLink(musicApp: MusicAppId, track: Pick<TrackMeta, "title" | "artist">): MusicAppLink {
  const info = CATALOG.find((entry) => entry.id === musicApp);
  if (info === undefined) throw new Error(`unknown music app: ${musicApp}`);
  const query = [track.artist, titleForSearch(track.title)].filter((part) => part.length > 0).join(" ");
  return { musicApp, trackId: null, url: info.searchUrl(query), match: "search" };
}

export function asLink(musicApp: MusicAppId, candidate: Candidate, match: MatchKind): MusicAppLink | null {
  if (!onMusicAppHost({ musicApp, url: candidate.url })) return null;
  return { musicApp, trackId: candidate.trackId, url: new URL(candidate.url).toString(), match };
}
