import { artistsMatch, normalizeTitle, pickBestMatch, titleForSearch } from "./matching/normalize";
import { parseLink } from "@boppin/paste";
import { parseSearchPage, parseSongPage } from "./music-apps/apple/apple-pages";
import { searchLink } from "./music-apps/music-app-links";
import { parseTrackPage } from "./music-apps/spotify";
import {
  arrivalUrl,
  bopPageOutcome,
  landingPageOptions,
  privacyPage,
  readerFrom,
  renderPage,
  settingsPage,
} from "@boppin/website";
import { SOURCE_MUSIC_APPS } from "./music-apps/source-music-apps";
import { BOP_ANSWER, type Bop } from "@boppin/bop";
import { bopAnswer } from "./web/api/answers";
import { answerText } from "./lib/answers";
import type { Candidate } from "./lib/types";

const SAMPLE: Candidate = {
  trackId: "1",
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
 * V8 compiles functions and regular expressions on first use, which measured several milliseconds for a first-time
 * paste, and start-up has a much larger CPU budget than a request's 10 ms.
 */
export function warmUp(): boolean {
  try {
    warmReaders();
    return warmPages(sampleBop());
  } catch {
    // A sample that stops parsing must never keep the Worker from starting.
    return false;
  }
}

function warmReaders(): void {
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
}

function sampleBop(): Bop {
  return {
    recording: {
      id: "00000000",
      isrc: null,
      title: SAMPLE.title,
      artist: SAMPLE.artist,
      album: SAMPLE.album,
      durationMs: 1,
      artworkUrl: SAMPLE.artworkUrl,
      createdAt: 0,
      checkedAt: 0,
    },
    links: [{ musicApp: "deezer", trackId: "1", url: SAMPLE.url, match: "source" }, searchLink("tidal", SAMPLE)],
  };
}

// V8 speeds JSX up only after several draws: the first Bop page took 11 ms of CPU after one, 5 ms after ten and no less
// after forty, and each draw adds about 3 ms to start-up.
const DRAWS = 10;

/**
 * Start-up allows no fetch, random values or bindings, so pages are rendered with a fixed nonce, not through
 * `pageRenderer`.
 */
function warmPages(bop: Bop): boolean {
  const reader = readerFrom(() => null, null);
  const { language } = reader;
  const url = new URL(`https://boppin.de${arrivalUrl(bop.recording.id)}&stopped=tidal`);
  // Its date is the first to load the languages' formats, which took a first privacy page over 10 ms.
  renderPage(privacyPage(language), "warm");
  renderPage(settingsPage(reader), "warm");
  const looking = true;
  answerText("/api/v1/bops", BOP_ANSWER, bopAnswer(bop, looking, url.origin, null));
  for (let draw = 0; draw < DRAWS; draw++) {
    renderPage(landingPageOptions({ origin: url.origin, language, sourceMusicApps: SOURCE_MUSIC_APPS }), "warm");
    const outcome = bopPageOutcome(reader, url, bop, looking);
    if ("redirect" in outcome) return false;
    renderPage(outcome, "warm");
  }
  return true;
}
