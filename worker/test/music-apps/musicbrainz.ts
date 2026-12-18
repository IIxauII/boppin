/** MusicBrainz for the tests of how boppin asks it, over one answer. */
import { askMusicBrainz } from "../../src/music-apps/musicbrainz";
import { recordedFetcher, type Recorded } from "../helpers";

export const ISRC = "GBARL0600786";

export async function askAnswering(recorded: Recorded | (() => Recorded)) {
  const fake = recordedFetcher({ "https://musicbrainz.org/": recorded });
  return { fake, answer: await askMusicBrainz(fake.fetch, ISRC) };
}
