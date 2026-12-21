import { bopPageOutcome } from "../src/pages/bop-page-outcome";
import type { PageOptions } from "../src/components/layout";
import { type Asked, inAskedFormat, pageRenderer, pageResponse } from "../src/components/page-renderer";
import { landingRoute } from "../src/pages/landing-route";
import {
  readPasteBox,
  REFUSAL_ANSWER,
  SUGGESTIONS_ANSWER,
  type RefusalAnswer,
  type SongRow,
  type SuggestionsAnswer,
} from "@boppin/paste";
import { arrivalUrl, changeDecision } from "../src/rules/saved-music-app";
import { messagePage } from "../src/pages/message";
import { privacyPage } from "../src/pages/privacy";
import { settingsPage } from "../src/pages/settings";
import { supportPage } from "../src/pages/support";
import type { StoreListing } from "../src/rules/contact";
import { bopEndpoint, liveEndpoint } from "../src/rules/endpoints";
import { CATALOG, type MusicAppInfo } from "@boppin/catalog";
import { BOP_ANSWER, LIVE_MESSAGE, type Bop, type BopAnswer, type LiveLink } from "@boppin/bop";
import * as v from "valibot";
import { searchLink } from "../test/bops";
import { readerOf, savedIn } from "../test/requests";
import { SOURCE_MUSIC_APPS } from "../test/source-music-apps";
import savedDone from "@boppin/bop/answers/saved/v1/bops/live/done.json";
import savedLink from "@boppin/bop/answers/saved/v1/bops/live/link.json";
import savedSnapshot from "@boppin/bop/answers/saved/v1/bops/live/snapshot.json";
import knownBop from "@boppin/bop/answers/saved/v1/bops/read/known-bop.json";
import newSong from "@boppin/bop/answers/saved/v1/bops/new-song.json";
import musicAppNotAnswering from "@boppin/paste/answers/saved/v1/bops/music-app-not-answering.json";
import unknownSite from "@boppin/paste/answers/saved/v1/bops/unknown-site.json";
import isrcTyped from "@boppin/paste/answers/saved/v1/suggestions/isrc.json";
import linkTyped from "@boppin/paste/answers/saved/v1/suggestions/link.json";
import songSearchDown from "@boppin/paste/answers/saved/v1/suggestions/song-search-down.json";
import visitorLimit from "@boppin/paste/answers/saved/v1/suggestions/visitor-limit.json";
import songsFound from "@boppin/paste/answers/saved/v1/suggestions/words.json";

function exampleLinks(musicApp: MusicAppInfo): LiveLink[] {
  return (musicApp.linkHosts ?? []).map((host) => ({
    id: musicApp.id,
    url: `https://${host.replace(/^\*\./u, "artist.")}/track/1`,
  }));
}

export const ID = newSong.body.bop.id;
export const PAGE = `https://boppin.test/s/${ID}`;
export const LIVE = `wss://boppin.test${liveEndpoint(ID)}`;
export const READ = `https://boppin.test${bopEndpoint(ID)}`;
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

const EVERY_MUSIC_APP_A_SEARCH: Bop = { ...BOP, links: CATALOG.map((musicApp) => searchLink(musicApp.id, track)) };

export const EVERY_MUSIC_APP_FOUND: readonly LiveLink[] = CATALOG.flatMap((musicApp) =>
  exampleLinks(musicApp).slice(0, 1),
);

export const APPLE_LINK: LiveLink = {
  id: "apple",
  url: "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421",
};
export const TIDAL_LINK: LiveLink = { id: "tidal", url: "https://tidal.com/track/1582390" };

const message = (sent: unknown): string => JSON.stringify(v.parse(LIVE_MESSAGE, sent));

// The saved snapshot holds Apple Music's link too, which the checks send themselves.
const LINKS_AT_OPENING = savedSnapshot.message.links.filter(({ id }: LiveLink) => id !== APPLE_LINK.id);

export const wire = {
  snapshot: (more: readonly LiveLink[] = []): string =>
    message({ ...savedSnapshot.message, links: [...LINKS_AT_OPENING, ...more] }),
  found: (links: readonly LiveLink[]): string => message({ ...savedLink.message, links }),
  done: (): string => message(savedDone.message),
} as const;

export function readOfBop(found: readonly LiveLink[]): string {
  const { bop, looking } = knownBop.body;
  const musicApps = bop.musicApps.map((musicApp: BopAnswer["bop"]["musicApps"][number]) => {
    const link = found.find(({ id }) => id === musicApp.id);
    return link === undefined ? musicApp : { ...musicApp, url: link.url, real: true };
  });
  return JSON.stringify(v.parse(BOP_ANSWER, { bop: { ...bop, musicApps }, looking } satisfies BopAnswer));
}

export type Song = Partial<Pick<Bop["recording"], "title" | "artist" | "album" | "artworkUrl">>;

export function render(
  url: string,
  cookie: string | null,
  looking: boolean,
  country: string | null,
  everyMusicAppASearch = false,
  song: Song = {},
): Promise<Fulfilment> {
  const bop = everyMusicAppASearch ? EVERY_MUSIC_APP_A_SEARCH : BOP;
  const outcome = bopPageOutcome(
    readerOf({ ...savedIn(cookie), country }),
    new URL(url),
    { ...bop, recording: { ...bop.recording, ...song } },
    looking,
  );
  return fulfilment(outcome instanceof Response ? outcome : pageResponse(outcome));
}

type SentHeaders = Readonly<Record<string, string>>;

const asked = (url: string, headers: SentHeaders): Asked => ({
  accept: headers.accept ?? null,
  origin: new URL(url).origin,
  markdownFailed: (error) => {
    throw error;
  },
});

export function renderLanding(url: string, headers: Readonly<Record<string, string>> = {}): Promise<Fulfilment> {
  const at = new URL(url);
  const page = landingRoute(at, readerOf({ headers }), SOURCE_MUSIC_APPS);
  return fulfilment(inAskedFormat(page, asked(url, headers)));
}

const rendered = (page: PageOptions, url: string, headers: SentHeaders): Promise<Fulfilment> =>
  fulfilment(pageRenderer(asked(url, headers))(page));

export function renderPrivacy(url: string, headers: SentHeaders): Promise<Fulfilment> {
  return rendered(privacyPage(readerOf({ headers }).language), url, headers);
}

export function renderSupport(url: string, headers: SentHeaders): Promise<Fulfilment> {
  return rendered(supportPage(readerOf({ headers }).language), url, headers);
}

export function renderPageMissing(url: string, headers: SentHeaders): Promise<Fulfilment> {
  return rendered(messagePage(readerOf({ headers }).language, "pageMissing"), url, headers);
}

export function renderSettings(
  headers: Readonly<Record<string, string>>,
  storeListings?: readonly StoreListing[],
): Promise<Fulfilment> {
  return fulfilment(settingsPage(readerOf({ headers }), storeListings));
}

export function renderChange(url: string, cookie: string | null): Promise<Fulfilment> {
  return fulfilment(changeDecision(readerOf(savedIn(cookie)), new URL(url)));
}

export function renderPasted(): Promise<Fulfilment> {
  return fulfilment(Response.json(newSong.body satisfies BopAnswer, { status: newSong.status }));
}

const REFUSALS = {
  "unknown site": unknownSite,
  "music app not answering": musicAppNotAnswering,
  "visitor limit": visitorLimit,
  "song search down": songSearchDown,
} as const;
export type RefusalName = keyof typeof REFUSALS;

export function renderRefused(refusal: RefusalName): Promise<Fulfilment> {
  const { status, body } = REFUSALS[refusal];
  return fulfilment(Response.json(v.parse(REFUSAL_ANSWER, body) satisfies RefusalAnswer, { status }));
}

/** Another server between boppin and the page answers such a page. */
export function renderUnreadable(): Promise<Fulfilment> {
  return fulfilment(
    new Response("<title>502 Bad Gateway</title>", { status: 502, headers: { "Content-Type": "text/html" } }),
  );
}

/** Without their covers, so only a check that serves a cover sees one. */
export const SUGGESTED_ROWS: readonly SongRow[] = songsFound.body.songs.map((song: SongRow) => ({
  ...song,
  cover: null,
}));

export function renderSuggestions(typed: string, songs: readonly SongRow[]): Promise<Fulfilment> {
  const { kind } = readPasteBox(typed, new URL(PAGE).hostname);
  if (kind === "link") return fulfilment(Response.json(linkTyped.body satisfies SuggestionsAnswer));
  if (kind === "isrc") return fulfilment(Response.json(isrcTyped.body satisfies SuggestionsAnswer));
  return fulfilment(Response.json(v.parse(SUGGESTIONS_ANSWER, { ...songsFound.body, songs })));
}

type Fulfilment = {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
};

async function fulfilment(response: Response): Promise<Fulfilment> {
  return { status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() };
}
