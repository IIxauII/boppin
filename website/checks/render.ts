// Renders the real share page for one bop, and the landing page, as the Worker answers them, so the
// checks drive the same markup, styles, CSP and scripts without a Worker or a Bop's object behind them.
import { shareOutcome } from "../src/share-outcome";
import { pageResponse } from "../src/layout";
import { landingPage } from "../src/landing";
import { suggestAnswer } from "../src/suggestions";
import { songSearchWords, type SuggestRefusal } from "@boppin/paste";
import { arrivalUrl, landingDecision } from "../src/saved-music-app";
import { pasteFailedPage } from "../src/landing-route";
import type { PasteAnswer } from "../src/paste-box";
import { CATALOG, type AppId, type AppInfo } from "@boppin/catalog";
import { liveLinks, type AppLink, type Bop, type LinksAnswer, type LiveLink, type LiveMessage } from "@boppin/bop";
import { SOURCE_APPS } from "../test/source-apps";

// The Worker's search link for this song, which its finders hand over for an App with no real link.
// Built here from the Catalog, as the website imports nothing from the Worker; the title has nothing
// the Worker's search would cut.
function searchLink(app: AppId, song: { title: string; artist: string }): AppLink {
  const info = CATALOG.find((entry) => entry.id === app);
  if (info === undefined) throw new Error(`unknown App: ${app}`);
  return { musicApp: app, trackId: null, url: info.searchUrl(`${song.artist} ${song.title}`), match: "search" };
}

/** One per link host, as a finder would hand them over. */
function exampleLinks(app: AppInfo): LiveLink[] {
  return (app.linkHosts ?? []).map((host) => ({ musicApp: app.id, url: `https://${host.replace(/^\*\./, "artist.")}/track/1` }));
}

export const ID = "Ab3dE9xZ";
export const PAGE = `https://boppin.test/s/${ID}`;
export const LIVE = `${PAGE.replace(/^https/, "wss")}/live`;
export const LINKS = `${PAGE}/links`;
/** Where a paste of the bop lands: its share page, as the Maker. */
export const ARRIVAL = new URL(arrivalUrl(ID), PAGE).href;
const track = { title: "Never Gonna Give You Up", artist: "Rick Astley" };
const BOP: Bop = {
  recording: { id: ID, isrc: "GBARL0600786", ...track, album: null, durationMs: 213_573, artworkUrl: null, createdAt: 1, checkedAt: 1 },
  links: [
    { musicApp: "spotify", trackId: "4uLU6hMCjMI75M1A2tKUQC", url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", match: "source" },
    searchLink("apple", track),
    { musicApp: "deezer", trackId: "14408104", url: "https://www.deezer.com/track/14408104", match: "fuzzy" },
    ...(["youtube", "tidal", "amazon", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"] as const).map((app) => searchLink(app, track)),
  ],
};

/** No stored bop looks like this: it lets a found link swap in for every App at once. */
const EVERY_APP_A_SEARCH: Bop = { ...BOP, links: CATALOG.map((app) => searchLink(app.id, track)) };

export const EVERY_APP_FOUND: LiveLink[] = CATALOG.flatMap((app) => exampleLinks(app).slice(0, 1));

export const APPLE_LINK: LiveLink = { musicApp: "apple", url: "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421" };
export const TIDAL_LINK: LiveLink = { musicApp: "tidal", url: "https://tidal.com/track/1582390" };

/** What the Bop's object sends a socket and what /s/<id>/links answers, as the text that travels. */
export const wire = {
  snapshot: (more: readonly LiveLink[] = []): string => JSON.stringify({ type: "snapshot", links: [...liveLinks(BOP.links), ...more] } satisfies LiveMessage),
  found: (links: readonly LiveLink[]): string => JSON.stringify({ type: "link", links: [...links] } satisfies LiveMessage),
  done: (): string => JSON.stringify({ type: "done" } satisfies LiveMessage),
  links: (links: readonly LiveLink[] = []): string => JSON.stringify({ links: [...links] } satisfies LinksAnswer),
};

export type Song = Partial<Pick<Bop["recording"], "title" | "artist" | "album">>;

export async function render(
  url: string,
  cookie: string | null,
  looking: boolean,
  country: string | null,
  everyAppASearch = false,
  song: Song = {},
): Promise<Fulfilment> {
  const request = new Request(url, { headers: cookie === null ? {} : { Cookie: cookie } });
  // Node's Request drops the `cf` a Worker's request carries.
  Object.defineProperty(request, "cf", { value: { country } });
  const bop = everyAppASearch ? EVERY_APP_A_SEARCH : BOP;
  const outcome = shareOutcome(request, new URL(request.url), { ...bop, recording: { ...bop.recording, ...song } }, looking);
  return fulfilment(outcome instanceof Response ? outcome : pageResponse(outcome));
}

export function renderLanding(url: string): Promise<Fulfilment> {
  const request = new Request(url);
  const parsed = new URL(url);
  return fulfilment(landingPage({ shows: "paste-box", origin: parsed.origin, sourceApps: SOURCE_APPS, savedMusicAppView: landingDecision(request, parsed, "paste-box") }));
}

/** The landing page after a paste that failed, the paste back in the box under its error. */
export function renderPasteFailed(url: string, pasted: string): Promise<Fulfilment> {
  const request = new Request(url);
  const parsed = new URL(url);
  return fulfilment(landingPage({ shows: "paste-failed", origin: parsed.origin, sourceApps: SOURCE_APPS, pasted, error: "No song found.", savedMusicAppView: landingDecision(request, parsed, "paste-failed") }, 404));
}

/** /api/paste's answer to the page's script for a paste of the bop. */
export function renderPasted(): Promise<Fulfilment> {
  return fulfilment(Response.json({ to: arrivalUrl(ID) } satisfies PasteAnswer));
}

/** /api/paste's answer to a paste it refuses: the message as JSON for the script, the landing page for a form post. */
export function renderRefused(byScript: boolean, url: string, pasted: string, message: string): Promise<Fulfilment> {
  if (byScript) return fulfilment(Response.json({ error: message } satisfies PasteAnswer, { status: 422 }));
  const request = new Request(url, { method: "POST" });
  return fulfilment(pasteFailedPage(request, new URL(url), { pasted, message, status: 422, sourceApps: SOURCE_APPS }));
}

export const SUGGESTED_ROWS = [
  { link: "https://www.deezer.com/track/908604612", title: "Blinding Lights", artist: "The Weeknd", album: null, cover: null },
  { link: "https://www.deezer.com/track/3638278102", title: "Blinding Lights", artist: "Emily Dawn", album: null, cover: null },
  { link: "https://www.deezer.com/track/2695430402", title: "Blinding Lights (Country Version)", artist: "Tebey", album: null, cover: null },
  { link: "https://www.deezer.com/track/851937072", title: "Blinding Lights (Acoustic Version)", artist: "Victoria Voss", album: null, cover: null },
  { link: "https://www.deezer.com/track/1486911192", title: "Blinding Lights", artist: "Loi", album: null, cover: null },
];

/** /api/suggest's answer for `typed`: these rows, none, or a refusal for any words; the paste mark for a link. */
export function renderSuggestions(typed: string, answer: typeof SUGGESTED_ROWS | SuggestRefusal): Promise<Fulfilment> {
  return fulfilment(suggestAnswer(songSearchWords(typed, new URL(PAGE).hostname) === null ? "paste" : answer));
}

type Fulfilment = { status: number; headers: Record<string, string>; body: string };

async function fulfilment(response: Response): Promise<Fulfilment> {
  return { status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() };
}
