import { CATALOG, type MusicAppId } from "@boppin/catalog";
import type { Bop, MusicAppLink } from "@boppin/bop";
import type { HTMLElement } from "node-html-parser";
import { bopPageOutcome } from "../src/pages/bop-page-outcome";
import type { PageOptions } from "../src/components/layout";
import type { Redirect } from "../src/rules/redirect";
import type { BopPageView } from "../src/rules/saved-music-app";
import { pageOf } from "./page";
import { answered, ORIGIN, readerOf, type Visit } from "./requests";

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

export const COVER = "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673";

export const FULL_BOP: Bop = {
  recording: { ...RECORDING, artworkUrl: COVER },
  links: CATALOG.map(({ id }) => REAL_LINKS.find(({ musicApp }) => musicApp === id) ?? searchLink(id, RECORDING)),
};

export function bopPageData(
  bop: Bop,
  query = "",
  { looking = false, ...visit }: Visit & { readonly looking?: boolean } = {},
): PageOptions {
  const url = new URL(`${ORIGIN}/s/${bop.recording.id}${query}`);
  const outcome = bopPageOutcome(readerOf(visit), url, bop, looking);
  if ("redirect" in outcome) throw new TypeError("not the bop page");
  return outcome;
}

export function bopPage(...asked: Readonly<Parameters<typeof bopPageData>>): Promise<HTMLElement> {
  return pageOf(answered(bopPageData(...asked)));
}

export function shownPage(decision: Redirect | BopPageView): BopPageView {
  if ("redirect" in decision) throw new TypeError("not the bop page");
  return decision;
}
