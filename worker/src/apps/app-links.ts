import { CATALOG, onAppHost, type AppId } from "@boppin/catalog";
import { titleForSearch } from "../lib/normalize";
import type { MatchKind, AppLink } from "@boppin/bop";
import type { Candidate, TrackMeta } from "../types";

export function searchLink(app: AppId, track: Pick<TrackMeta, "title" | "artist">): AppLink {
  const info = CATALOG.find((entry) => entry.id === app);
  if (info === undefined) throw new Error(`unknown App: ${app}`);
  const query = [track.artist, titleForSearch(track.title)].filter((part) => part.length > 0).join(" ");
  return { provider: app, providerId: null, url: info.searchUrl(query), match: "search" };
}

export function asLink(app: AppId, candidate: Candidate, match: MatchKind): AppLink | null {
  if (!onAppHost({ provider: app, url: candidate.url })) return null;
  return { provider: app, providerId: candidate.providerId, url: new URL(candidate.url).toString(), match };
}
