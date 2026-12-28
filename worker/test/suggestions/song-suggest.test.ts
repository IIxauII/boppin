import { beforeEach, describe, expect, it } from "vitest";
import { songRows } from "../../src/suggestions/song-search";
import type { SongHit } from "../../src/music-apps/deezer";
import { looksEnded, resetBops } from "../bops";
import blindingLig from "../fixtures/deezer-suggest-blinding-lig.json";
import blindingLigJson from "../fixtures/deezer-suggest-blinding-lig.json?raw";
import deezerBlindingLightsJson from "../fixtures/deezer-track-blinding-lights.json?raw";
import hallelujahJeffBuckley from "../fixtures/deezer-songs-hallelujah-jeff-buckley.json";
import neverGonna from "../fixtures/deezer-songs-never-gonna-give-you-up.json";
import { HEALTHY, madeId } from "../helpers";
import { BLINDING_LIG, setup, songs } from "./suggestion-calls";

beforeEach(async () => {
  await resetBops();
});

describe("typed text a paste would be refused for", () => {
  it("answers as for a link and asks Deezer nothing, as bopping it says why", async () => {
    const { suggest, calls } = setup({});
    const texts = {
      "Deezer's bare host": "deezer.com",
      "YouTube's bare host": "youtube.com",
      "Spotify's bare host": "open.spotify.com",
      "a bare short-link host": "spotify.link",
      "more than 2048 characters": "blinding lights ".repeat(129),
      "a link to an unknown site": "https://example.com/blinding-lights",
      "a Spotify URI that is not a song": "spotify:album:4yP0hdKOZPNshxUOjY0cZj",
    };

    for (const [what, typed] of Object.entries(texts)) {
      const response = await suggest(typed);
      expect(response.status, what).toBe(200);
      expect(await response.json(), what).toEqual({ kind: "link", songs: [] });
    }
    expect(calls).toEqual([]);
  });
});

const HALLELUJAH_JEFF_BUCKLEY = "https://api.deezer.com/search?q=hallelujah%20jeff%20buckley&limit=5";

const hit = (id: number, cover: string | null): SongHit => ({
  link: `https://www.deezer.com/track/${id}`,
  isrc: `USAAA000000${id}`,
  title: `Song ${id}`,
  artist: "Artist",
  album: "Album",
  cover,
});

describe("the songs of suggestions", () => {
  it("leaves out a hit without an ISRC and a second hit with the same ISRC", async () => {
    const body: { data: Array<{ isrc?: string }> } = structuredClone(blindingLig);
    delete body.data[1]!.isrc;
    body.data[3]!.isrc = body.data[2]!.isrc!;
    const { suggest } = setup({ [BLINDING_LIG]: { body: JSON.stringify(body) } });

    const shown = await songs(await suggest("blinding lig"));

    expect(shown.map((row) => row.artist)).toEqual(["The Weeknd", "Tebey", "Loi"]);
  });

  it("shows the album on two rows with the same title and artist, and on no other row", async () => {
    const body = { ...hallelujahJeffBuckley, data: [0, 1, 5, 15, 17].map((i) => hallelujahJeffBuckley.data[i]) };
    const { suggest } = setup({ [HALLELUJAH_JEFF_BUCKLEY]: { body: JSON.stringify(body) } });

    const shown = await songs(await suggest("hallelujah jeff buckley"));

    expect(shown).toHaveLength(5);
    expect(shown.filter((row) => row.album !== null).map((row) => [row.title, row.artist, row.album])).toEqual([
      ["Hallelujah", "Jeff Buckley", "Grace"],
      ["Hallelujah", "Jeff Buckley", "You and I (Expanded Edition)"],
    ]);
  });

  it("drops off-host, relative, and data: covers in songRows defensively", () => {
    const valid = "https://cdn-images.dzcdn.net/images/cover/abc/250x250-000000-80-0-0.jpg";

    const rows = songRows([
      hit(1, valid),
      hit(2, "https://evil.example/cover.jpg"),
      hit(3, "/images/cover.jpg"),
      hit(4, "data:image/png;base64,abc"),
      hit(5, null),
    ]);

    expect(rows.map((row) => row.cover)).toEqual([valid, null, null, null, null]);
  });
});

const NEVER_GONNA = "https://api.deezer.com/search?q=never%20gonna%20give%20you%20up&limit=5";

describe("a picked Suggestion", () => {
  it("makes its song's bop through the paste path", async () => {
    const { suggest, submit, settled } = setup({
      ...HEALTHY,
      [BLINDING_LIG]: { body: blindingLigJson },
      "https://api.deezer.com/track/908604612": { body: deezerBlindingLightsJson },
    });
    const [weeknd] = await songs(await suggest("blinding lig"));

    const picked = await submit(weeknd!.link);

    expect(await picked.json()).toMatchObject({ bop: { title: "Blinding Lights", artist: "The Weeknd" } });
    await settled();
    await looksEnded();
  });

  it("leads to the same bop as the song's pasted link", async () => {
    const { suggest, submit, settled } = setup({
      ...HEALTHY,
      [NEVER_GONNA]: { body: JSON.stringify({ ...neverGonna, data: neverGonna.data.slice(0, 5) }) },
    });
    const fromSpotify = await submit("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC");
    const [rick] = await songs(await suggest("never gonna give you up"));
    expect(rick).toMatchObject({
      link: "https://www.deezer.com/track/14408104",
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
    });

    const picked = await submit(rick!.link);

    expect(await madeId(picked)).toBe(await madeId(fromSpotify));
    await settled();
    await looksEnded();
  });
});
