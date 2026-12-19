import type { FinderPlan } from "../../src/music-apps/finder-types";
import type { MusicAppId } from "@boppin/catalog";
import type { TrackMeta } from "../../src/lib/types";

export const SOURCE: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 214_000,
  artworkUrl: null,
  isrc: null,
};

export function finder(
  name: string,
  musicApps: readonly MusicAppId[],
  canRun: (details: TrackMeta) => boolean = () => true,
): FinderPlan {
  return { name, musicApps, canRun };
}
