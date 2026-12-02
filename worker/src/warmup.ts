import { artistsMatch, normalizeTitle, pickBestMatch, titleForSearch } from "./lib/normalize";
import { parseLink } from "./lib/parse-url";
import { parseSearchPage, parseSongPage } from "./apps/apple";
import { searchLink } from "./apps/app-links";
import { parseTrackPage } from "./apps/spotify";
import { arrivalUrl, landingDecision } from "./saved-app";
import { shareOutcome } from "./share-route";
import { SOURCE_APPS } from "./source-apps";
import type { Bop } from "@boppin/bop";
import type { Candidate } from "./types";
import { landingPageOptions } from "./ui/landing";
import { renderPage } from "./ui/layout";

const SAMPLE: Candidate = {
  providerId: "1",
  url: "https://www.deezer.com/track/1",
  title: "Warm Up (Remastered 2011) - Radio Edit",
  artist: "Sigur Rós & Friends",
  album: "Warm Up (Deluxe Edition)",
  durationMs: 200_000,
  artworkUrl: "https://i.scdn.co/image/warm",
  isrc: null,
  readable: true,
};

/**
 * V8 compiles functions and regular expressions on first use, which measured several milliseconds
 * for a first-time paste; start-up has a much larger CPU budget than a request's 10 ms. Only pure
 * code may run here: no fetch, no random values, no bindings, so pages are rendered with a fixed
 * nonce, not through `pageResponse`.
 *
 * Returns whether every sample ran: index.ts logs `warmup_failed` when one didn't, and tests use it
 * to see a warm-up that silently stopped warming.
 */
export function warmUp(): boolean {
  try {
    for (const link of [
      "Listen: https://open.spotify.com/intl-de/track/4uLU6hMCjMI75M1A2tKUQC?si=1.",
      "https://music.apple.com/de/album/x/1?i=2",
      "https://www.deezer.com/de/track/3",
      "https://spotify.link/abc",
    ]) {
      parseLink(link);
    }
    normalizeTitle(SAMPLE.title);
    titleForSearch(SAMPLE.title);
    artistsMatch(SAMPLE.artist, "Sigur Ros");
    pickBestMatch(SAMPLE, [SAMPLE, { ...SAMPLE, title: "Warm Up", durationMs: 201_000 }]);
    parseTrackPage(
      '<head><meta property="og:title" content="Warm &amp; Up"/><meta property="og:type" content="music.song"/>' +
        '<meta property="og:description" content="A · B · Song · 2020"/><meta name="music:duration" content="200"/></head>',
    );
    parseSongPage(
      '<head><meta property="og:url" content="https://music.apple.com/de/song/x/1"><script type="application/ld+json">' +
        '{"name":"Warm Up","audio":{"duration":"PT3M20S","byArtist":[{"name":"A"}],"inAlbum":{"name":"B"}}}</script></head>',
      "1",
      "de",
    );
    parseSearchPage(
      '<script type="application/json" id="serialized-server-data">{"data":[{"data":{"sections":[{"id":"track-section - song","items":' +
        '[{"title":"Warm Up","subtitleLinks":[{"title":"A"}],"contentDescriptor":{"kind":"song","identifiers":{"storeAdamID":"1"},"url":"https://music.apple.com/de/album/x/1?i=1"}}]}]}}]}</script>',
    );
    const bop: Bop = {
      recording: { id: "00000000", isrc: null, title: SAMPLE.title, artist: SAMPLE.artist, album: SAMPLE.album, durationMs: 1, artworkUrl: SAMPLE.artworkUrl, createdAt: 0, checkedAt: 0 },
      links: [
        { provider: "deezer", providerId: "1", url: SAMPLE.url, match: "source" },
        searchLink("tidal", SAMPLE),
      ],
    };
    const landing = new URL("https://boppin.de/");
    renderPage(landingPageOptions({ shows: "paste-box", origin: landing.origin, sourceApps: SOURCE_APPS, savedApp: landingDecision(new Request(landing), landing, "paste-box") }), "warm");
    // A paste lands on its share page as the Maker, so that is the page a first paste waits for.
    const url = new URL(`https://boppin.de${arrivalUrl(bop.recording.id)}&stopped=tidal`);
    const request = new Request(url);
    JSON.stringify(bop);
    const looking = true;
    // The Maker's arrival never Auto-opens, so a redirect here means the sample no longer warms the share page.
    const outcome = shareOutcome(request, url, bop, looking);
    if (outcome instanceof Response) return false;
    renderPage(outcome, "warm");
    return true;
  } catch {
    // Warming up is an optimisation; a sample that stops parsing must never keep the Worker from starting.
    return false;
  }
}
