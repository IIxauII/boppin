import { beforeEach, describe, expect, it } from "vitest";
import { looksEnded, resetBops } from "./bops";
import blindingLig from "./fixtures/deezer-suggest-blinding-lig.json";
import blindingLigJson from "./fixtures/deezer-suggest-blinding-lig.json?raw";
import deezerBlindingLightsJson from "./fixtures/deezer-track-blinding-lights.json?raw";
import hallelujahJeffBuckley from "./fixtures/deezer-songs-hallelujah-jeff-buckley.json";
import neverGonna from "./fixtures/deezer-songs-never-gonna-give-you-up.json";
import { HEALTHY } from "./helpers";
import { BLINDING_LIG, setup, rows } from "./suggestion-rows";

beforeEach(async () => {
  await resetBops();
});

describe("suggestions as you type", () => {
  it("asks Deezer's search for five songs and answers with their rows, The Weeknd's first", async () => {
    const { suggest, calls } = setup({ [BLINDING_LIG]: { body: blindingLigJson } });

    const response = await suggest("blinding lig");

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(calls).toEqual([BLINDING_LIG]);
    const shown = rows(await response.text());
    expect(shown.map((row) => `${row.title} – ${row.artist}`)).toEqual([
      "Blinding Lights – The Weeknd",
      "Blinding Lights – Emily Dawn",
      "Blinding Lights (Country Version) – Tebey",
      "Blinding Lights (Acoustic Version) – Victoria Voss",
      "Blinding Lights – Loi",
    ]);
    expect(shown[0]).toEqual({
      link: "https://www.deezer.com/track/908604612",
      title: "Blinding Lights",
      artist: "The Weeknd",
      album: null,
      cover: "https://cdn-images.dzcdn.net/images/cover/fd00ebd6d30d7253f813dba3bb1c66a9/250x250-000000-80-0-0.jpg",
    });
  });

  it("answers 200 and no rows when Deezer finds nothing", async () => {
    const { suggest } = setup({
      "https://api.deezer.com/search?q=zzqxv%20blorp&limit=5": { body: '{"data":[],"total":0}' },
    });

    const response = await suggest("zzqxv blorp");

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
  });
});

describe("typed text that is no song search", () => {
  it("asks Deezer nothing for fewer than three characters, or for a link", async () => {
    const { suggest, calls } = setup({});

    for (const typed of ["bl", " é ", "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", "USUG11904206"]) {
      const response = await suggest(typed);
      expect(response.status, typed).toBe(200);
      expect(await response.text(), typed).toBe("");
    }
    expect(calls).toEqual([]);
  });

  it("marks the answer for a link as a paste, a bare host and path included, and for words doesn't", async () => {
    const { suggest } = setup({
      [BLINDING_LIG]: { body: blindingLigJson },
      "https://api.deezer.com/search?q=example.com%2Fsong&limit=5": { body: '{"data":[]}' },
    });

    for (const typed of [
      "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
      "USUG11904206",
      "deezer.com/track/908604612",
      "open.spotify.com/album/6N9PS4QXF1D0OWPk0Sxtb4",
    ]) {
      expect((await suggest(typed)).headers.get("X-Boppin-Paste"), typed).toBe("1");
    }
    for (const typed of ["blinding lig", "bl", "example.com/song"]) {
      expect((await suggest(typed)).headers.get("X-Boppin-Paste"), typed).toBeNull();
    }
  });
});

describe("typed text a paste would be refused for", () => {
  it("answers no rows and asks Deezer nothing for text a paste would be refused for", async () => {
    const { suggest, calls } = setup({});
    const texts = {
      "Deezer's bare host": "deezer.com",
      "YouTube's bare host": "youtube.com",
      "Spotify's bare host": "open.spotify.com",
      "a bare short-link host": "spotify.link",
      "more than 2048 characters": "blinding lights ".repeat(129),
      "nothing but spaces": "   ",
      "a link to an unknown site": "https://example.com/blinding-lights",
      "a Spotify URI that is not a song": "spotify:album:4yP0hdKOZPNshxUOjY0cZj",
    };

    for (const [what, typed] of Object.entries(texts)) {
      const response = await suggest(typed);
      expect(response.status, what).toBe(200);
      expect(response.headers.get("Cache-Control"), what).toBe("no-store");
      expect(await response.text(), what).toBe("");
    }
    expect(calls).toEqual([]);
  });
});

describe("the requests the suggestions take", () => {
  it("takes only a form post", async () => {
    const { suggest } = setup({});

    expect((await suggest("blinding lig", { method: "GET", body: null })).status).toBe(405);
    expect((await suggest("blinding lig", { headers: { "Content-Type": "application/json" } })).status).toBe(400);
  });
});

const HALLELUJAH_JEFF_BUCKLEY = "https://api.deezer.com/search?q=hallelujah%20jeff%20buckley&limit=5";

describe("the rows of suggestions", () => {
  it("leaves out a hit without an ISRC and a second hit with the same ISRC", async () => {
    const body: { data: Array<{ isrc?: string }> } = structuredClone(blindingLig);
    delete body.data[1]!.isrc;
    body.data[3]!.isrc = body.data[2]!.isrc!;
    const { suggest } = setup({ [BLINDING_LIG]: { body: JSON.stringify(body) } });

    const shown = rows(await (await suggest("blinding lig")).text());

    expect(shown.map((row) => row.artist)).toEqual(["The Weeknd", "Tebey", "Loi"]);
  });

  it("shows the album on two rows with the same title and artist, and on no other row", async () => {
    // Five of the recorded hits for these words: Deezer's 1st, 2nd, 6th, 16th and 18th.
    const body = { ...hallelujahJeffBuckley, data: [0, 1, 5, 15, 17].map((i) => hallelujahJeffBuckley.data[i]) };
    const { suggest } = setup({ [HALLELUJAH_JEFF_BUCKLEY]: { body: JSON.stringify(body) } });

    const shown = rows(await (await suggest("hallelujah jeff buckley")).text());

    expect(shown).toHaveLength(5);
    expect(shown.filter((row) => row.album !== null).map((row) => [row.title, row.artist, row.album])).toEqual([
      ["Hallelujah", "Jeff Buckley", "Grace"],
      ["Hallelujah", "Jeff Buckley", "You and I (Expanded Edition)"],
    ]);
  });
});

const NEVER_GONNA = "https://api.deezer.com/search?q=never%20gonna%20give%20you%20up&limit=5";

describe("a picked Suggestion", () => {
  it("makes its song's bop through the paste path", async () => {
    const { suggest, submit, request, settled } = setup({
      ...HEALTHY,
      [BLINDING_LIG]: { body: blindingLigJson },
      "https://api.deezer.com/track/908604612": { body: deezerBlindingLightsJson },
    });
    const [weeknd] = rows(await (await suggest("blinding lig")).text());

    const picked = await submit(weeknd!.link);

    expect(picked.status).toBe(303);
    const bopPage = await (await request(picked.headers.get("Location")!)).text();
    expect(bopPage).toContain('<h1 class="title">Blinding Lights</h1>');
    expect(bopPage).toContain('<p class="artist">The Weeknd</p>');
    await settled();
    await looksEnded();
  });

  it("leads to the same bop as the song's pasted link", async () => {
    const { suggest, submit, settled } = setup({
      ...HEALTHY,
      [NEVER_GONNA]: { body: JSON.stringify({ ...neverGonna, data: neverGonna.data.slice(0, 5) }) },
    });
    const fromSpotify = await submit("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC");
    const [rick] = rows(await (await suggest("never gonna give you up")).text());
    expect(rick).toMatchObject({
      link: "https://www.deezer.com/track/14408104",
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
    });

    const picked = await submit(rick!.link);

    expect(picked.headers.get("Location")).toBe(fromSpotify.headers.get("Location"));
    await settled();
    await looksEnded();
  });
});
