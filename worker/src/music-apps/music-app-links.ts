import { CATALOG, onMusicAppHost, type MusicAppId } from "@boppin/catalog";
import { titleForSearch } from "../lib/normalize";
import type { MatchKind, MusicAppLink } from "@boppin/bop";
import type { Candidate, TrackMeta } from "../types";

export function searchLink(musicApp: MusicAppId, track: Pick<TrackMeta, "title" | "artist">): MusicAppLink {
  const info = CATALOG.find((entry) => entry.id === musicApp);
  if (info === undefined) throw new Error(`unknown music app: ${musicApp}`);
  const query = [track.artist, titleForSearch(track.title)].filter((part) => part.length > 0).join(" ");
  return { musicApp: musicApp, trackId: null, url: info.searchUrl(query), match: "search" };
}

export function asLink(musicApp: MusicAppId, candidate: Candidate, match: MatchKind): MusicAppLink | null {
  if (!onMusicAppHost({ musicApp: musicApp, url: candidate.url })) return null;
  return { musicApp: musicApp, trackId: candidate.trackId, url: new URL(candidate.url).toString(), match };
}
