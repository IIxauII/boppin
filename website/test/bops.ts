import { CATALOG, type MusicAppId } from "@boppin/catalog";
import type { Bop, MusicAppLink } from "@boppin/bop";
import type { HTMLElement } from "node-html-parser";
import { bopPageOutcome } from "../src/bop-page-outcome";
import { pageResponse } from "../src/layout";
import type { BopPageView } from "../src/saved-music-app";
import { pageOf } from "./page";
import { ORIGIN, requestTo, type Visit } from "./requests";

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

// The Worker's search cuts parts of some titles, which this doesn't, so a title here has none of them.
export function searchLink(
  musicApp: MusicAppId,
  song: { readonly title: string; readonly artist: string },
): MusicAppLink {
  const info = CATALOG.find((entry) => entry.id === musicApp);
  if (info === undefined) throw new Error(`unknown music app: ${musicApp}`);
  return { musicApp, trackId: null, url: info.searchUrl(`${song.artist} ${song.title}`), match: "search" };
}

const REAL_LINKS: readonly MusicAppLink[] = [
  {
    musicApp: "spotify",
    trackId: "4uLU6hMCjMI75M1A2tKUQC",
    url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
    match: "source",
  },
  {
    musicApp: "apple",
    trackId: "1559885421",
    url: "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421",
    match: "isrc",
  },
  DEEZERS_REAL_LINK,
];

/** A bop with a link for every music app, real ones for Spotify, Apple Music and Deezer. */
export const FULL_BOP: Bop = {
  recording: { ...RECORDING, artworkUrl: "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673" },
  links: CATALOG.map(({ id }) => REAL_LINKS.find(({ musicApp }) => musicApp === id) ?? searchLink(id, RECORDING)),
};

export function bopPageResponse(
  bop: Bop,
  query = "",
  { looking = false, ...visit }: Visit & { readonly looking?: boolean } = {},
): Response {
  const request = requestTo(`${ORIGIN}/s/${bop.recording.id}${query}`, visit);
  const outcome = bopPageOutcome(request, new URL(request.url), bop, looking);
  if (outcome instanceof Response) throw new TypeError("not the bop page");
  return pageResponse(outcome);
}

export function bopPage(...asked: Readonly<Parameters<typeof bopPageResponse>>): Promise<HTMLElement> {
  return pageOf(bopPageResponse(...asked));
}

export function shownPage(decision: Response | BopPageView): BopPageView {
  if (decision instanceof Response) throw new TypeError("not the bop page");
  return decision;
}
