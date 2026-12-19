import deezerIsrcGotyeGbJson from "../fixtures/deezer-isrc-gotye-gb.json?raw";
import deezerIsrcGotyeJson from "../fixtures/deezer-isrc-gotye.json?raw";
import deezerNotFoundJson from "../fixtures/deezer-notfound.json?raw";
import deezerSearchNoneJson from "../fixtures/deezer-search-none.json?raw";
import embedTwoArtistsHtml from "../fixtures/spotify-embed-two-artists.html?raw";
import { HEALTHY, type Recorded } from "../helpers";

export const GOTYE_LINK = "https://open.spotify.com/track/4wCmqSrbyCgxEXROQE6vtV";

export const GOTYE_ROUTES: Record<string, Recorded> = {
  ...HEALTHY,
  "https://open.spotify.com/track/": { status: 403 },
  "https://open.spotify.com/embed/track/4wCmqSrbyCgxEXROQE6vtV": { body: embedTwoArtistsHtml },
  "https://api.deezer.com/search": { body: deezerSearchNoneJson },
  "https://api.deezer.com/track/isrc:": { body: deezerNotFoundJson },
  "https://api.deezer.com/track/isrc:AUZS21100040": { body: deezerIsrcGotyeJson },
  "https://api.deezer.com/track/isrc:GBUM71111004": { body: deezerIsrcGotyeGbJson },
};
