// PROTOTYPE for #482, not production: Bop page states to draw both ways. Bundled by compare.mjs and bench.mjs.
import { CATALOG, musicAppName, type MusicAppId } from "@boppin/catalog";
import { arrivalUrl } from "../saved-music-app";
import type { Bop } from "@boppin/bop";
import { bopPageOutcome } from "../bop-page-outcome";
import { pageHeaders, renderPage, type PageOptions } from "../layout";
import { landingContext, landingPageOptions } from "../landing";
import { suggestAnswer } from "../suggestions";
import { SuggestionRows } from "./suggestion-row";
import { withJsxRenderer, withOwnRenderer } from "./one-layout";
import { jsx } from "hono/jsx";

export { withJsxRenderer, withOwnRenderer, suggestAnswer, pageHeaders, renderPage, musicAppName };

const ID = "Ab3dE9xZ";
const COVER = "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673";
const REAL: ReadonlySet<MusicAppId> = new Set(["spotify", "deezer", "apple", "tidal"]);

export function bopOf(song: Partial<Bop["recording"]> = {}): Bop {
  const recording = {
    id: ID,
    isrc: null,
    title: "Never Gonna Give You Up",
    artist: "Rick Astley",
    album: "Whenever You Need Somebody",
    durationMs: 1,
    artworkUrl: COVER,
    createdAt: 1,
    checkedAt: 1,
    ...song,
  };
  return {
    recording,
    links: CATALOG.map(({ id, searchUrl }) =>
      REAL.has(id)
        ? { musicApp: id, trackId: "1", url: `https://example.com/${id}?a=1&b=2`, match: "isrc" as const }
        : {
            musicApp: id,
            trackId: null,
            url: searchUrl(`${recording.artist} ${recording.title}`),
            match: "search" as const,
          },
    ),
  };
}

export const CASES: Record<
  string,
  {
    query?: string;
    cookie?: string;
    language?: string;
    looking?: boolean;
    song?: Partial<Bop["recording"]>;
    path?: string;
  }
> = {
  plain: {},
  looking: { looking: true },
  german: { language: "de" },
  maker: { path: arrivalUrl(ID), looking: true },
  "saved, shown": { cookie: "saved-music-app=qobuz", query: "?show=1" },
  stopped: { query: "?stopped=tidal" },
  "stopped, german": { query: "?stopped=tidal", language: "de" },
  saved: { query: "?show=1&saved=spotify", cookie: "saved-music-app=spotify" },
  "opens here": { query: "?show=1", cookie: "saved-music-app=spotify" },
  "no cover, no album": { song: { artworkUrl: null, album: null } },
  "no artist": { song: { artist: "" } },
  long: {
    song: {
      title: "A very long title that has to wrap over more than one line on a phone <b>&\"'",
      artist: "Donaudampfschifffahrtsgesellschaftskapitän & Friends",
      album: "An album with a long name (Deluxe Edition) [Remastered]",
    },
  },
};

export function options(name: string, today: boolean): PageOptions {
  const { query = "", cookie, language = "en", looking = false, song = {}, path } = CASES[name] ?? {};
  const url = new URL(`https://boppin.de${path ?? `/s/${ID}${query}`}`);
  if (today) url.searchParams.set("today", "");
  const request = new Request(url, {
    headers: { "Accept-Language": language, ...(cookie === undefined ? {} : { Cookie: cookie }) },
  });
  Object.defineProperty(request, "cf", { value: { country: "DE" } });
  const outcome = bopPageOutcome(request, url, bopOf(song), looking);
  if (outcome instanceof Response) throw new Error(`${name} redirects`);
  return outcome;
}

export function landing(today: boolean, language = "en"): PageOptions {
  const url = new URL("https://boppin.de/");
  const request = new Request(url, { headers: { "Accept-Language": language } });
  return {
    ...landingPageOptions(landingContext(request, url, [{ id: "spotify" }, { id: "deezer" }], { shows: "paste-box" })),
    today,
  };
}

export const ROWS = [
  {
    link: "https://www.deezer.com/track/1?a=1&b=2",
    title: 'Blinding <Lights> & "co"',
    artist: "The Weeknd",
    album: null,
    cover: null,
  },
  {
    link: "https://www.deezer.com/track/2",
    title: "Blinding Lights",
    artist: "Loi",
    album: "After Hours",
    cover: "https://cdn-images.dzcdn.net/images/cover/1.jpg",
  },
];

export const rowsInJsx = (): string => String(jsx(SuggestionRows, { rows: ROWS }));
