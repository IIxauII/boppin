import { describe, expect, it } from "vitest";
import { bandcampLook } from "../../src/music-apps/bandcamp";
import type { Fetcher } from "../../src/lib/types";
import challengeHtml from "../fixtures/bandcamp-challenge.html?raw";
import noIsrcHtml from "../fixtures/bandcamp-track-no-isrc.html?raw";
import trackHtml from "../fixtures/bandcamp-track.html?raw";
import { pastedSong, recordedFetcher, trackedBody, type Routes } from "../helpers";
import { PAGE, SWEDEN, jsonLd } from "./bandcamp";

const PASTED = pastedSong("bandcamp", `${PAGE}?from=embed`);

function bandcamp(routes: Routes) {
  const fake = recordedFetcher(routes);
  const redirects: Array<RequestInit["redirect"]> = [];
  const fetch: Fetcher = (url, init) => {
    redirects.push(init?.redirect);
    return fake.fetch(url, init);
  };
  return { fake, redirects, look: bandcampLook(fetch) };
}

describe("Bandcamp look: the pasted track", () => {
  it("reads title, artist, album, length, cover and ISRC from the track page's JSON-LD", async () => {
    const { fake, look } = bandcamp({ [PAGE]: { body: trackHtml } });
    expect((await look.source(PASTED)).meta).toEqual({
      title: "Be Sweet",
      artist: "Japanese Breakfast",
      album: "Jubilee",
      durationMs: 195_000,
      artworkUrl: "https://f4.bcbits.com/img/a1594462619_10.jpg",
      isrc: "USJ5G2022502",
    });
    expect(fake.calls).toEqual([PAGE]);
  });

  it("links to the pasted track by its link without the query", async () => {
    const { look } = bandcamp({ [PAGE]: { body: trackHtml } });
    expect((await look.source(PASTED)).link).toEqual({
      musicApp: "bandcamp",
      trackId: "michellezauner/be-sweet",
      url: PAGE,
      match: "source",
    });
  });

  it("gives no ISRC when the artist entered none", async () => {
    const { look } = bandcamp({ [SWEDEN]: { body: noIsrcHtml } });
    const track = pastedSong("bandcamp", SWEDEN);
    expect((await look.source(track)).meta).toMatchObject({
      title: "Sweden",
      artist: "C418",
      album: "Minecraft - Volume Alpha",
      durationMs: 215_000,
      isrc: null,
    });
  });

  it("stops reading at the end of the JSON-LD block", async () => {
    const body = trackedBody([
      trackHtml,
      '\n<div id="pagedata" data-tralbum="{&quot;current&quot;:{}}"></div></body></html>',
    ]);
    const look = bandcampLook(() => Promise.resolve(new Response(body.stream)));
    expect((await look.source(PASTED)).meta.title).toBe("Be Sweet");
    expect(body.pulls()).toBe(1);
    expect(body.cancelled()).toBe(true);
  });
});

describe("Bandcamp look: details missing, or written another way", () => {
  it.each([
    ["an ISRC written with hyphens", '"isrcCode":"us-j5g-20-22502"', "USJ5G2022502"],
    ["an ISRC that isn't one", '"isrcCode":"n/a"', null],
    ["an empty ISRC", '"isrcCode":""', null],
  ])("reads %s", async (_, field, isrc) => {
    const { look } = bandcamp({
      [PAGE]: {
        body: jsonLd(`{"@type":"MusicRecording","name":"Be Sweet","byArtist":{"name":"Japanese Breakfast"},${field}}`),
      },
    });
    expect((await look.source(PASTED)).meta.isrc).toBe(isrc);
  });

  it("keeps a song with no album, length or cover", async () => {
    const { look } = bandcamp({
      [PAGE]: {
        body: jsonLd(
          '{"@type":"MusicRecording","name":"Be Sweet","byArtist":{"name":"Japanese Breakfast"},"duration":"soon","image":7}',
        ),
      },
    });
    expect((await look.source(PASTED)).meta).toEqual({
      title: "Be Sweet",
      artist: "Japanese Breakfast",
      album: null,
      durationMs: null,
      artworkUrl: null,
      isrc: null,
    });
  });

  it("reads a length given with hours and with the ISO T", async () => {
    const { look } = bandcamp({
      [PAGE]: {
        body: jsonLd('{"@type":"MusicRecording","name":"Long","byArtist":{"name":"A"},"duration":"PT01H02M03S"}'),
      },
    });
    expect((await look.source(PASTED)).meta.durationMs).toBe(3_723_000);
  });
});

describe("Bandcamp look: a track that can't be read", () => {
  it("says the song isn't there when the page is a 404", async () => {
    const { look } = bandcamp({ [PAGE]: { status: 404, body: "" } });
    await expect(look.source(PASTED)).rejects.toMatchObject({
      code: "musicAppHasNoSong",
      values: { musicApp: "Bandcamp" },
    });
  });

  it.each([
    ["the client challenge it answers some addresses with", { body: challengeHtml }],
    [
      "a page that is an album's",
      { body: jsonLd('{"@type":"MusicAlbum","name":"Jubilee","byArtist":{"name":"Japanese Breakfast"}}') },
    ],
    ["a JSON-LD block that isn't JSON", { body: jsonLd("{nope") }],
    [
      "a recording with no title",
      { body: jsonLd('{"@type":"MusicRecording","byArtist":{"name":"Japanese Breakfast"}}') },
    ],
    ["a 503", { status: 503, body: "" }],
  ] as const)("calls Bandcamp unavailable on %s", async (_, answer) => {
    const { look } = bandcamp({ [PAGE]: answer });
    await expect(look.source(PASTED)).rejects.toMatchObject({ code: "musicAppNotAnswering", values: {} });
  });
});

describe("Bandcamp look: intra-Bandcamp redirects", () => {
  const MOVED = "https://japanesebreakfast.bandcamp.com/track/be-sweet";

  it("follows an intra-Bandcamp redirect manually to another artist subdomain", async () => {
    const { fake, redirects, look } = bandcamp({
      [PAGE]: { status: 301, headers: { Location: MOVED } },
      [MOVED]: { body: trackHtml },
    });
    expect((await look.source(PASTED)).meta.title).toBe("Be Sweet");
    expect(fake.calls).toEqual([PAGE, MOVED]);
    expect(redirects).toEqual(["manual", "manual"]);
  });

  it("follows a relative redirect on the same artist subdomain", async () => {
    const renamed = "https://michellezauner.bandcamp.com/track/be-sweet-single";
    const { fake, redirects, look } = bandcamp({
      [PAGE]: { status: 302, headers: { Location: "/track/be-sweet-single" } },
      [renamed]: { body: trackHtml },
    });
    expect((await look.source(PASTED)).meta.title).toBe("Be Sweet");
    expect(fake.calls).toEqual([PAGE, renamed]);
    expect(redirects).toEqual(["manual", "manual"]);
  });

  it("stops following intra-Bandcamp redirects after the hop limit", async () => {
    const hop1 = "https://hop1.bandcamp.com/track/be-sweet";
    const hop2 = "https://hop2.bandcamp.com/track/be-sweet";
    const hop3 = "https://hop3.bandcamp.com/track/be-sweet";
    const { fake, look } = bandcamp({
      [PAGE]: { status: 302, headers: { Location: hop1 } },
      [hop1]: { status: 302, headers: { Location: hop2 } },
      [hop2]: { status: 302, headers: { Location: hop3 } },
      [hop3]: { body: trackHtml },
    });
    await expect(look.source(PASTED)).rejects.toMatchObject({ code: "musicAppNotAnswering", values: {} });
    expect(fake.calls).toEqual([PAGE, hop1, hop2]);
  });
});

describe("Bandcamp look: rejected redirects", () => {
  it.each([301, 302])("refuses a %i redirect to an external custom domain without fetching it", async (status) => {
    const external = "https://custom.example/track/be-sweet";
    const { fake, redirects, look } = bandcamp({
      [PAGE]: { status, headers: { Location: external } },
      [external]: { body: trackHtml },
    });
    await expect(look.source(PASTED)).rejects.toMatchObject({ code: "musicAppNotAnswering", values: {} });
    expect(fake.calls).toEqual([PAGE]);
    expect(redirects).toEqual(["manual"]);
  });

  it.each([
    ["an http downgrade", "http://michellezauner.bandcamp.com/track/be-sweet"],
    ["the bandcamp.com apex", "https://bandcamp.com/track/be-sweet"],
    ["a lookalike domain", "https://evilbandcamp.com/track/be-sweet"],
    ["a nested subdomain", "https://a.b.bandcamp.com/track/be-sweet"],
    ["a URL with credentials", "https://user:pass@michellezauner.bandcamp.com/track/be-sweet"],
    ["a URL with a custom port", "https://michellezauner.bandcamp.com:8443/track/be-sweet"],
    ["a protocol-relative external URL", "//custom.example/track/be-sweet"],
    ["an unparseable Location", "http://[::1"],
    ["an empty Location", ""],
  ] as const)("refuses a redirect to %s without following it", async (_, location) => {
    const { fake, look } = bandcamp({ [PAGE]: { status: 302, headers: { Location: location } } });
    await expect(look.source(PASTED)).rejects.toMatchObject({ code: "musicAppNotAnswering", values: {} });
    expect(fake.calls).toEqual([PAGE]);
  });

  it("refuses a 302 with no Location header", async () => {
    const { fake, look } = bandcamp({ [PAGE]: { status: 302 } });
    await expect(look.source(PASTED)).rejects.toMatchObject({ code: "musicAppNotAnswering", values: {} });
    expect(fake.calls).toEqual([PAGE]);
  });
});
