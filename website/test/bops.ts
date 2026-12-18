import type { Bop, MusicAppLink } from "@boppin/bop";
import type { BopPageView } from "../src/saved-music-app";

export const RECORDING: Bop["recording"] = {
  id: "Ab3dE9xZ",
  isrc: null,
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: null,
  artworkUrl: null,
  createdAt: 1,
  checkedAt: 1,
};

export const DEEZER_TRACK = "https://www.deezer.com/track/14408104";

export const DEEZERS_REAL_LINK: MusicAppLink = {
  musicApp: "deezer",
  trackId: "14408104",
  url: DEEZER_TRACK,
  match: "isrc",
};

export const BOP_WITH_DEEZERS_REAL_LINK: Bop = { recording: RECORDING, links: [DEEZERS_REAL_LINK] };

/** What the bop page shows, where the decision is to show it and not to send the reader on. */
export function shownPage(decision: Response | BopPageView): BopPageView {
  if (decision instanceof Response) throw new TypeError("not the bop page");
  return decision;
}
