import { describe, expect, it } from "vitest";
import { Refusal } from "@boppin/paste";
import { parseTrackPage, spotifyLook } from "../../src/music-apps/spotify";
import embedHtml from "../fixtures/spotify-embed.html?raw";
import embedNotFoundHtml from "../fixtures/spotify-embed-notfound.html?raw";
import embedTwoArtistsHtml from "../fixtures/spotify-embed-two-artists.html?raw";
import trackHtml from "../fixtures/spotify-track.html?raw";
import { networkDown, pastedSong, recordedFetcher, type Recorded, type Routes } from "../helpers";

const ID = "4uLU6hMCjMI75M1A2tKUQC";

const PAGE = `https://open.spotify.com/track/${ID}`;

const PASTED = pastedSong("spotify", `${PAGE}?si=abc`);

const EMBED = `https://open.spotify.com/embed/track/${ID}`;

const STRIPPED_PAGE = "<html><head><title>Spotify – Web Player</title></head><body></body></html>";

const dataScript = (json: string): string =>
  `<html><body><script id="__NEXT_DATA__" type="application/json">${json}</script></body></html>`;

const entityPage = (entity: string): string =>
  dataScript(`{"props":{"pageProps":{"state":{"data":{"entity":${entity}}}}}}`);

const timesOut = (): Recorded => {
  throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
};

function spotify(routes: Routes) {
  const fake = recordedFetcher(routes);
  return { fake, look: spotifyLook(fake.fetch) };
}

describe("Spotify look: the pasted track's public page (recorded responses)", () => {
  it("reads title, artist, album, length and cover from the public track page", async () => {
    const { fake, look } = spotify({ [PAGE]: { body: trackHtml } });
    expect((await look.source(PASTED)).meta).toEqual({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      album: "Whenever You Need Somebody",
      durationMs: 214_000,
      artworkUrl: "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673",
      isrc: null,
    });
    expect(fake.calls).toEqual([PAGE]);
  });

  it("links to the pasted track by its canonical link", async () => {
    const { look } = spotify({ [PAGE]: { body: trackHtml } });
    expect((await look.source(PASTED)).link).toEqual({ musicApp: "spotify", trackId: ID, url: PAGE, match: "source" });
  });

  it("ignores pages that aren't a song, and decodes entities", () => {
    expect(
      parseTrackPage(
        '<meta property="og:title" content="Some Album"/><meta property="og:type" content="music.album"/>',
      ),
    ).toBeNull();
    const track = parseTrackPage(
      '<meta property="og:title" content="Rock &amp; Roll &#x27;n&#39; &quot;Soul&quot;"/><meta property="og:type" content="music.song"/>' +
        '<meta property="og:description" content="AC/DC · Back In Black · Song · 1980"/><meta name="music:duration" content="255"/>',
    );
    expect(track).toMatchObject({
      title: "Rock & Roll 'n' \"Soul\"",
      artist: "AC/DC",
      album: "Back In Black",
      durationMs: 255_000,
    });
  });
});

describe("Spotify look: the embed page, when the track page gives no song (recorded responses)", () => {
  it("reads title, artist, length and cover from the embed page when the track page has no Open Graph tags", async () => {
    const { fake, look } = spotify({ [PAGE]: { body: STRIPPED_PAGE }, [EMBED]: { body: embedHtml } });
    const { meta, link } = await look.source(PASTED);
    expect(meta).toEqual({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      album: null,
      durationMs: 213_573,
      artworkUrl: "https://image-cdn-ak.spotifycdn.com/image/ab67616d0000b273255e131abc1410833be95673",
      isrc: null,
    });
    expect(link).toEqual({ musicApp: "spotify", trackId: ID, url: PAGE, match: "source" });
    expect(fake.calls).toEqual([PAGE, EMBED]);
  });

  it("names every artist of the embed page, as the track page does", async () => {
    const { look } = spotify({ [PAGE]: { status: 403 }, [EMBED]: { body: embedTwoArtistsHtml } });
    expect((await look.source(PASTED)).meta).toMatchObject({
      title: "Somebody That I Used To Know",
      artist: "Gotye, Kimbra",
      durationMs: 244_973,
    });
  });

  it.each([
    ["is blocked", { status: 403 }],
    ["times out", timesOut],
    ["can't be reached", networkDown],
  ])("reads the embed page when the track page %s", async (_, fails: Recorded | (() => Recorded)) => {
    const { fake, look } = spotify({ [PAGE]: fails, [EMBED]: { body: embedHtml } });
    const { meta, link } = await look.source(PASTED);
    expect(meta).toMatchObject({ title: "Never Gonna Give You Up", artist: "Rick Astley", durationMs: 213_573 });
    expect(link).toEqual({ musicApp: "spotify", trackId: ID, url: PAGE, match: "source" });
    expect(fake.calls).toEqual([PAGE, EMBED]);
  });
});

describe("Spotify look: an embed page that isn't in the shape it knows", () => {
  it("keeps the title when the embed page's artists, length and cover aren't in the shape it knows", async () => {
    const odd = entityPage(
      '{"name":"Never Gonna Give You Up","artists":{},"duration":"3:34","visualIdentity":{"image":[null,{"url":7}]}}',
    );
    const { look } = spotify({ [PAGE]: { status: 403 }, [EMBED]: { body: odd } });
    expect((await look.source(PASTED)).meta).toEqual({
      title: "Never Gonna Give You Up",
      artist: "",
      album: null,
      durationMs: null,
      artworkUrl: null,
      isrc: null,
    });
  });

  it("leaves out an artist the embed page gives no name", async () => {
    const page = entityPage('{"name":"Never Gonna Give You Up","artists":[{"name":"Rick Astley"},{"name":""},null]}');
    const { look } = spotify({ [PAGE]: { status: 403 }, [EMBED]: { body: page } });
    expect((await look.source(PASTED)).meta.artist).toBe("Rick Astley");
  });
});

describe("Spotify look: a song that doesn't exist", () => {
  it("says the song doesn't exist when the track page fails and the embed page says not found", async () => {
    const { fake, look } = spotify({ [PAGE]: { status: 403 }, [EMBED]: { body: embedNotFoundHtml } });
    await expect(look.source(PASTED)).rejects.toMatchObject({
      code: "musicAppHasNoSong",
      values: { musicApp: "Spotify" },
    });
    expect(fake.calls).toEqual([PAGE, EMBED]);
  });

  it("says the song doesn't exist on a 404, without asking the embed page", async () => {
    const { fake, look } = spotify({ [PAGE]: { status: 404 } });
    await expect(look.source(PASTED)).rejects.toMatchObject({
      code: "musicAppHasNoSong",
      values: { musicApp: "Spotify" },
    });
    expect(fake.calls).toEqual([PAGE]);
  });

  it("says the song doesn't exist when the track page fails and the embed page answers 404", async () => {
    const { look } = spotify({ [PAGE]: { status: 403 }, [EMBED]: { status: 404 } });
    await expect(look.source(PASTED)).rejects.toMatchObject({
      code: "musicAppHasNoSong",
      values: { musicApp: "Spotify" },
    });
  });
});

describe("Spotify look: Spotify unavailable", () => {
  it.each([
    ["has no data script", { body: embedHtml.replace(/<script id="__NEXT_DATA__"[\s\S]*?<\/script>/u, "") }],
    ["has a data script that isn't JSON", { body: dataScript('{"props":') }],
    ["has a data script without a track", { body: dataScript('{"props":{"pageProps":{}}}') }],
    ["has a data script that is JSON null", { body: dataScript("null") }],
    [
      "has a data script whose track is null",
      { body: dataScript('{"props":{"pageProps":{"state":{"data":{"entity":null}}}}}') },
    ],
    [
      "has a data script whose track has no name",
      {
        body: dataScript('{"props":{"pageProps":{"state":{"data":{"entity":{"artists":[{"name":"Rick Astley"}]}}}}}}'),
      },
    ],
    ["is blocked", { status: 403 }],
    ["fails", { status: 500 }],
  ])("reports Spotify as unavailable when the track page fails and the embed page %s", async (_, embed: Recorded) => {
    const { fake, look } = spotify({ [PAGE]: { status: 403 }, [EMBED]: embed });
    const failure = look.source(PASTED);
    await expect(failure).rejects.toBeInstanceOf(Refusal);
    await expect(failure).rejects.toMatchObject({ code: "musicAppNotAnswering", values: {} });
    expect(fake.calls).toEqual([PAGE, EMBED]);
  });

  it("reports Spotify as unavailable when the embed page's data is not a track", async () => {
    const album = entityPage('{"type":"album","name":"Whenever You Need Somebody"}');
    const { look } = spotify({ [PAGE]: { status: 403 }, [EMBED]: { body: album } });
    await expect(look.source(PASTED)).rejects.toMatchObject({ code: "musicAppNotAnswering", values: {} });
  });

  it("reports Spotify as unavailable when the track page and the embed page both time out", async () => {
    const { fake, look } = spotify({ [PAGE]: timesOut, [EMBED]: timesOut });
    await expect(look.source(PASTED)).rejects.toMatchObject({ code: "musicAppNotAnswering", values: {} });
    expect(fake.calls).toEqual([PAGE, EMBED]);
  });
});
