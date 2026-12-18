// Renders the real bop page for one bop, and the landing page, as the Worker answers them, so the
// checks drive the same markup, styles, CSP and scripts without a Worker or a Bop's object behind them.
import { bopPageOutcome } from "../src/bop-page-outcome";
import { pageResponse } from "../src/layout";
import { landingContext, landingPage } from "../src/landing";
import { suggestAnswer } from "../src/suggestions";
import { songSearchWords, type SongRow, type SuggestRefusal } from "@boppin/paste";
import { arrivalUrl, changeDecision } from "../src/saved-music-app";
import { settingsPage } from "../src/settings";
import type { StoreListing } from "../src/contact";
import { pasteFailedPage } from "../src/landing-route";
import type { PasteAnswer } from "../src/paste-box";
import { CATALOG, type MusicAppId, type MusicAppInfo } from "@boppin/catalog";
import { liveLinks, type MusicAppLink, type Bop, type LinksAnswer, type LiveLink, type LiveMessage } from "@boppin/bop";
import { SOURCE_MUSIC_APPS } from "../test/source-music-apps";
import musicAppNotAnswering from "@boppin/paste/answers/saved/v1/paste/music-app-not-answering.json";
import unknownSite from "@boppin/paste/answers/saved/v1/paste/unknown-site.json";

// The Worker's search link for this song, which its finders hand over for a music app with no real link.
// Built here from the Catalog, as the website imports nothing from the Worker; the title has nothing
// the Worker's search would cut.
function searchLink(musicApp: MusicAppId, song: { readonly title: string; readonly artist: string }): MusicAppLink {
  const info = CATALOG.find((entry) => entry.id === musicApp);
  if (info === undefined) throw new Error(`unknown music app: ${musicApp}`);
  return { musicApp, trackId: null, url: info.searchUrl(`${song.artist} ${song.title}`), match: "search" };
}

/** One per link host, as a finder would hand them over. */
function exampleLinks(musicApp: MusicAppInfo): LiveLink[] {
  return (musicApp.linkHosts ?? []).map((host) => ({
    musicApp: musicApp.id,
    url: `https://${host.replace(/^\*\./u, "artist.")}/track/1`,
  }));
}

export const ID = "Ab3dE9xZ";
export const PAGE = `https://boppin.test/s/${ID}`;
export const LIVE = `wss://boppin.test/api/v1/bop-pages/${ID}/live`;
export const LINKS = `https://boppin.test/api/v1/bop-pages/${ID}/links`;
/** Where a paste of the bop lands: its bop page, as the Maker. */
export const ARRIVAL = new URL(arrivalUrl(ID), PAGE).href;
const track = { title: "Never Gonna Give You Up", artist: "Rick Astley" };
const BOP: Bop = {
  recording: {
    id: ID,
    isrc: "GBARL0600786",
    ...track,
    album: null,
    durationMs: 213_573,
    artworkUrl: null,
    createdAt: 1,
    checkedAt: 1,
  },
  links: [
    {
      musicApp: "spotify",
      trackId: "4uLU6hMCjMI75M1A2tKUQC",
      url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
      match: "source",
    },
    searchLink("apple", track),
    { musicApp: "deezer", trackId: "14408104", url: "https://www.deezer.com/track/14408104", match: "fuzzy" },
    ...(["youtube", "tidal", "amazon", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"] as const).map(
      (musicApp) => searchLink(musicApp, track),
    ),
  ],
};

/** No stored bop looks like this: it lets a found link swap in for every music app at once. */
const EVERY_MUSIC_APP_A_SEARCH: Bop = { ...BOP, links: CATALOG.map((musicApp) => searchLink(musicApp.id, track)) };

export const EVERY_MUSIC_APP_FOUND: readonly LiveLink[] = CATALOG.flatMap((musicApp) =>
  exampleLinks(musicApp).slice(0, 1),
);

export const APPLE_LINK: LiveLink = {
  musicApp: "apple",
  url: "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421",
};
export const TIDAL_LINK: LiveLink = { musicApp: "tidal", url: "https://tidal.com/track/1582390" };

/** What the Bop's object sends a socket and what LINKS answers, as the text that travels. */
export const wire = {
  snapshot: (more: readonly LiveLink[] = []): string =>
    JSON.stringify({ type: "snapshot", links: [...liveLinks(BOP.links), ...more] } satisfies LiveMessage),
  found: (links: readonly LiveLink[]): string =>
    JSON.stringify({ type: "link", links: [...links] } satisfies LiveMessage),
  done: (): string => JSON.stringify({ type: "done" } satisfies LiveMessage),
  links: (links: readonly LiveLink[] = []): string => JSON.stringify({ links: [...links] } satisfies LinksAnswer),
} as const;

export type Song = Partial<Pick<Bop["recording"], "title" | "artist" | "album" | "artworkUrl">>;

export function render(
  url: string,
  cookie: string | null,
  looking: boolean,
  country: string | null,
  everyMusicAppASearch = false,
  song: Song = {},
): Promise<Fulfilment> {
  const request = new Request(url, { headers: cookie === null ? {} : { Cookie: cookie } });
  // Node's Request drops the `cf` a Worker's request carries.
  Object.defineProperty(request, "cf", { value: { country } });
  const bop = everyMusicAppASearch ? EVERY_MUSIC_APP_A_SEARCH : BOP;
  const outcome = bopPageOutcome(
    request,
    new URL(request.url),
    { ...bop, recording: { ...bop.recording, ...song } },
    looking,
  );
  return fulfilment(outcome instanceof Response ? outcome : pageResponse(outcome));
}

export function renderLanding(url: string): Promise<Fulfilment> {
  return fulfilment(
    landingPage(landingContext(new Request(url), new URL(url), SOURCE_MUSIC_APPS, { shows: "paste-box" })),
  );
}

/** The Settings page for the browser's request headers (its cookie, user agent and languages), with these store listings. */
export function renderSettings(
  url: string,
  headers: Readonly<Record<string, string>>,
  storeListings?: readonly StoreListing[],
): Promise<Fulfilment> {
  return fulfilment(settingsPage(new Request(url, { headers }), storeListings));
}

/** A pick on Settings or a bop page's Stop auto-opening: the redirect, and the cookie it sets. */
export function renderChange(url: string, cookie: string | null): Promise<Fulfilment> {
  return fulfilment(
    changeDecision(new Request(url, { headers: cookie === null ? {} : { Cookie: cookie } }), new URL(url)),
  );
}

/** The landing page after a paste that failed, the paste back in the box and its error in the note. */
export function renderPasteFailed(url: string, pasted: string): Promise<Fulfilment> {
  return fulfilment(
    landingPage(
      landingContext(new Request(url), new URL(url), SOURCE_MUSIC_APPS, {
        shows: "paste-failed",
        pasted,
        error: "No song found.",
        englishError: "No song found.",
      }),
      404,
    ),
  );
}

/** The paste endpoint's answer to the page's script for a paste of the bop. */
export function renderPasted(): Promise<Fulfilment> {
  return fulfilment(Response.json({ to: arrivalUrl(ID) } satisfies PasteAnswer));
}

/** The paste endpoint's refusals, as the Worker's tests saved them: one that trying again can't help, and one it can. */
const REFUSALS = { "unknown site": unknownSite, "music app not answering": musicAppNotAnswering } as const;
export type RefusalName = keyof typeof REFUSALS;

/** The paste endpoint's answer to a paste it refuses: as JSON for the script, the landing page with the message for a form post. */
export function renderRefused(
  byScript: boolean,
  url: string,
  pasted: string,
  refusal: RefusalName,
): Promise<Fulfilment> {
  const { status, body } = REFUSALS[refusal];
  if (byScript) return fulfilment(Response.json(body satisfies PasteAnswer, { status }));
  const request = new Request(url, { method: "POST" });
  return fulfilment(
    pasteFailedPage(request, new URL(url), {
      pasted,
      message: () => body.error,
      status,
      sourceMusicApps: SOURCE_MUSIC_APPS,
    }),
  );
}

export const SUGGESTED_ROWS: readonly SongRow[] = [
  {
    link: "https://www.deezer.com/track/908604612",
    title: "Blinding Lights",
    artist: "The Weeknd",
    album: null,
    cover: null,
  },
  {
    link: "https://www.deezer.com/track/3638278102",
    title: "Blinding Lights",
    artist: "Emily Dawn",
    album: null,
    cover: null,
  },
  {
    link: "https://www.deezer.com/track/2695430402",
    title: "Blinding Lights (Country Version)",
    artist: "Tebey",
    album: null,
    cover: null,
  },
  {
    link: "https://www.deezer.com/track/851937072",
    title: "Blinding Lights (Acoustic Version)",
    artist: "Victoria Voss",
    album: null,
    cover: null,
  },
  {
    link: "https://www.deezer.com/track/1486911192",
    title: "Blinding Lights",
    artist: "Loi",
    album: null,
    cover: null,
  },
];

/** The suggest endpoint's answer for `typed`: these rows, none, or a refusal for any words; the paste mark for a link. */
export function renderSuggestions(typed: string, answer: typeof SUGGESTED_ROWS | SuggestRefusal): Promise<Fulfilment> {
  return fulfilment(suggestAnswer(songSearchWords(typed, new URL(PAGE).hostname) === null ? "paste" : answer));
}

type Fulfilment = {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
};

async function fulfilment(response: Response): Promise<Fulfilment> {
  return { status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() };
}
