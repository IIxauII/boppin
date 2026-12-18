import { describe, expect, it } from "vitest";
import { parseLink, type ShortRef } from "@boppin/paste";
import { expandShortLink } from "../src/lib/short-links";
import { recordedFetcher } from "./helpers";

// The Spotify and Deezer responses here are modelled on the music apps' documented behaviour (a
// redirect, or a landing page containing the track URL); no real short link was available to record.
const SPOTIFY_ID = "4uLU6hMCjMI75M1A2tKUQC";

function short(url: string): ShortRef {
  const parsed = parseLink(url);
  if (parsed.kind !== "short") throw new Error("not a short link");
  return parsed;
}

describe("expandShortLink", () => {
  it("follows a spotify.link redirect to the track", async () => {
    const fake = recordedFetcher({
      "https://spotify.link/AbC123": {
        status: 307,
        headers: { Location: `https://open.spotify.com/track/${SPOTIFY_ID}?si=xyz&_branch_match_id=1` },
      },
    });
    expect(await expandShortLink(fake.fetch, short("https://spotify.link/AbC123"))).toMatchObject({
      musicApp: "spotify",
      id: SPOTIFY_ID,
    });
    expect(fake.calls).toEqual(["https://spotify.link/AbC123"]);
  });

  it("asks each hop for a manual redirect and follows its Location itself", async () => {
    const hops: Record<string, string> = {
      "https://deezer.page.link/AbC": "https://link.deezer.com/s/xyz",
      "https://link.deezer.com/s/xyz": "https://www.deezer.com/de/track/14408104",
    };
    const asked: Array<{ url: string; redirect: RequestInit["redirect"] }> = [];
    const fetcher = (url: string, init?: RequestInit) => {
      asked.push({ url, redirect: init?.redirect });
      return Promise.resolve(new Response(null, { status: 302, headers: { Location: hops[url]! } }));
    };
    expect(await expandShortLink(fetcher, short("https://deezer.page.link/AbC"))).toMatchObject({
      musicApp: "deezer",
      id: "14408104",
    });
    expect(asked).toEqual([
      { url: "https://deezer.page.link/AbC", redirect: "manual" },
      { url: "https://link.deezer.com/s/xyz", redirect: "manual" },
    ]);
  });

  it("follows several hops", async () => {
    const fake = recordedFetcher({
      "https://deezer.page.link/AbC": { status: 302, headers: { Location: "https://link.deezer.com/s/xyz" } },
      "https://link.deezer.com/s/xyz": {
        status: 302,
        headers: { Location: "https://www.deezer.com/de/track/14408104?utm_source=share" },
      },
    });
    expect(await expandShortLink(fake.fetch, short("https://deezer.page.link/AbC"))).toMatchObject({
      musicApp: "deezer",
      id: "14408104",
    });
  });
});

describe("a short link whose host fails", () => {
  it("rejects with the request's own error when a hop gets no answer", async () => {
    const down = new TypeError("network down");
    const unreachable = () => Promise.reject(down);
    await expect(expandShortLink(unreachable, short("https://spotify.link/x"))).rejects.toBe(down);
  });

  it("says a music service isn't answering when a hop fails with a server error", async () => {
    const failing = recordedFetcher({ "https://spotify.link/": { status: 503, body: "<html>error</html>" } });
    await expect(expandShortLink(failing.fetch, short("https://spotify.link/x"))).rejects.toMatchObject({
      code: "musicAppNotAnswering",
      values: {},
    });
  });

  it.each([
    { link: "https://spotify.link/x", status: 403 },
    { link: "https://spotify.link/x", status: 429 },
    { link: "https://deezer.page.link/x", status: 403 },
    { link: "https://deezer.page.link/x", status: 429 },
    { link: "https://deezer.page.link/x", status: 500 },
    { link: "https://apple.co/x", status: 403 },
    { link: "https://apple.co/x", status: 429 },
    { link: "https://apple.co/x", status: 502 },
  ] as const)("says a music service isn't answering when $link answers $status", async ({ link, status }) => {
    const refusing = recordedFetcher({ [link]: { status } });
    await expect(expandShortLink(refusing.fetch, short(link))).rejects.toMatchObject({
      code: "musicAppNotAnswering",
      values: {},
    });
  });

  it("says a music service isn't answering when a later hop fails", async () => {
    const fake = recordedFetcher({
      "https://deezer.page.link/AbC": { status: 302, headers: { Location: "https://link.deezer.com/s/xyz" } },
      "https://link.deezer.com/s/xyz": { status: 503 },
    });
    await expect(expandShortLink(fake.fetch, short("https://deezer.page.link/AbC"))).rejects.toMatchObject({
      code: "musicAppNotAnswering",
    });
  });

  it.each([404, 410, 400])("still calls a short link whose host answers %i a dead link", async (status) => {
    const gone = recordedFetcher({ "https://apple.co/x": { status } });
    await expect(expandShortLink(gone.fetch, short("https://apple.co/x"))).rejects.toMatchObject({
      code: "musicAppShortLinkNotASong",
    });
  });
});

describe("reading a short link's landing page", () => {
  it("reads the track URL out of an HTML landing page", async () => {
    const fake = recordedFetcher({
      "https://spotify.link/AbC123": {
        body: `<html><script>window.location.replace("https://open.spotify.com/track/${SPOTIFY_ID}?si=1")</script></html>`,
      },
    });
    expect(await expandShortLink(fake.fetch, short("https://spotify.link/AbC123"))).toMatchObject({
      musicApp: "spotify",
      id: SPOTIFY_ID,
    });
  });

  it("reads its own music app's track URL out of a landing page that names another music app's first", async () => {
    const fake = recordedFetcher({
      "https://link.deezer.com/s/xyz": {
        body: `<a href="https://open.spotify.com/track/${SPOTIFY_ID}">also on Spotify</a><a href="https://www.deezer.com/track/14408104">open</a>`,
      },
    });
    expect(await expandShortLink(fake.fetch, short("https://link.deezer.com/s/xyz"))).toMatchObject({
      musicApp: "deezer",
      id: "14408104",
    });
  });

  it("refuses a short link to an album instead of picking a song off its page", async () => {
    const fake = recordedFetcher({
      "https://link.deezer.com/s/album": { status: 302, headers: { Location: "https://www.deezer.com/de/album/123" } },
      "https://www.deezer.com/": { body: '<a href="https://www.deezer.com/track/14408104">first track</a>' },
    });
    await expect(expandShortLink(fake.fetch, short("https://link.deezer.com/s/album"))).rejects.toMatchObject({
      code: "notASong",
    });
    expect(fake.calls).toEqual(["https://link.deezer.com/s/album"]);
  });

  it("only reads a landing page on the short-link hosts themselves", async () => {
    const fake = recordedFetcher({
      "https://spotify.link/x": { status: 302, headers: { Location: "https://open.spotify.com/some/landing" } },
      "https://open.spotify.com/": { body: `<a href="https://open.spotify.com/track/${SPOTIFY_ID}">a song</a>` },
    });
    await expect(expandShortLink(fake.fetch, short("https://spotify.link/x"))).rejects.toMatchObject({
      code: "musicAppShortLinkNotASong",
    });
  });
});

describe("a hop expandShortLink doesn't follow", () => {
  it("never follows a hop to a host outside the music apps' own", async () => {
    const fake = recordedFetcher({
      "https://spotify.link/": { status: 302, headers: { Location: "https://internal.example/admin" } },
    });
    await expect(expandShortLink(fake.fetch, short("https://spotify.link/x"))).rejects.toMatchObject({
      code: "musicAppShortLinkNotASong",
    });
    expect(fake.calls).toEqual(["https://spotify.link/x"]);
  });

  it("gives a clear message for a dead link, a non-https hop and a redirect loop", async () => {
    await expect(
      expandShortLink(
        recordedFetcher({ "https://spotify.link/": { status: 404 } }).fetch,
        short("https://spotify.link/x"),
      ),
    ).rejects.toMatchObject({
      code: "musicAppShortLinkNotASong",
    });
    await expect(
      expandShortLink(
        recordedFetcher({ "https://spotify.link/": { status: 302, headers: { Location: "http://10.0.0.1/" } } }).fetch,
        short("https://spotify.link/x"),
      ),
    ).rejects.toMatchObject({ code: "musicAppShortLinkNotASong" });
    const loop = recordedFetcher({
      "https://spotify.link/": { status: 302, headers: { Location: "https://spotify.link/x" } },
    });
    await expect(expandShortLink(loop.fetch, short("https://spotify.link/x"))).rejects.toMatchObject({
      code: "musicAppShortLinkNotASong",
    });
    expect(loop.calls).toHaveLength(5);
  });
});

describe("apple.co, from the redirects recorded in test/fixtures/README.md", () => {
  const SONG =
    "https://geo.music.apple.com/us/album/sag-harbor/6781030197?i=6781030199?app=music&ls=1&itscg=80005&itsct=sng_tyler_sagharbor_062426";
  const ALBUM =
    "https://music.apple.com/us/album/that-guy-single/6781040566?app=music&ls=1&itscg=80005&itsct=sng_tyler_thatguy_062426";
  const SUBSCRIBE =
    "https://geo.music.apple.com/subscribe?at=1010l3afu&ct=How+much+is+apple+music+article&itscg=30200&itsct=toolbox_linkbuilder&ls=1&app=music";

  it("follows the redirect to the song", async () => {
    const fake = recordedFetcher({ "https://apple.co/sagharbor": { status: 302, headers: { Location: SONG } } });
    expect(await expandShortLink(fake.fetch, short("https://apple.co/sagharbor"))).toEqual({
      kind: "track",
      musicApp: "apple",
      id: "6781030199",
      storefront: "us",
      canonical: "https://music.apple.com/song/6781030199",
    });
    expect(fake.calls).toEqual(["https://apple.co/sagharbor"]);
  });

  it("refuses a link that lands on an album as not a single song", async () => {
    const fake = recordedFetcher({ "https://apple.co/thatguy": { status: 302, headers: { Location: ALBUM } } });
    await expect(expandShortLink(fake.fetch, short("https://apple.co/thatguy"))).rejects.toMatchObject({
      code: "notASong",
    });
    expect(fake.calls).toEqual(["https://apple.co/thatguy"]);
  });

  it("calls a link that lands on any other Apple page a dead link, without asking that page", async () => {
    const fake = recordedFetcher({ "https://apple.co/47OzHUx": { status: 301, headers: { Location: SUBSCRIBE } } });
    await expect(expandShortLink(fake.fetch, short("https://apple.co/47OzHUx"))).rejects.toMatchObject({
      code: "musicAppShortLinkNotASong",
    });
    expect(fake.calls).toEqual(["https://apple.co/47OzHUx"]);
  });
});

describe("an apple.co link that leads to no Apple Music song", () => {
  it("refuses a link that lands on a song in another music app", async () => {
    const fake = recordedFetcher({
      "https://apple.co/x": { status: 302, headers: { Location: `https://open.spotify.com/track/${SPOTIFY_ID}` } },
    });
    await expect(expandShortLink(fake.fetch, short("https://apple.co/x"))).rejects.toMatchObject({
      code: "musicAppShortLinkNotASong",
    });
  });

  it("never hops on through another music app's short link", async () => {
    const fake = recordedFetcher({
      "https://apple.co/x": { status: 302, headers: { Location: "https://link.deezer.com/s/xyz" } },
      "https://link.deezer.com/s/xyz": {
        status: 302,
        headers: { Location: "https://www.deezer.com/track/14408104" },
      },
    });
    await expect(expandShortLink(fake.fetch, short("https://apple.co/x"))).rejects.toMatchObject({
      code: "musicAppShortLinkNotASong",
    });
    expect(fake.calls).toEqual(["https://apple.co/x"]);
  });

  it("never reads a page apple.co answers with, nor hops through apple.co again", async () => {
    const page = recordedFetcher({
      "https://apple.co/x": { body: `<a href="https://open.spotify.com/track/${SPOTIFY_ID}">a song</a>` },
    });
    await expect(expandShortLink(page.fetch, short("https://apple.co/x"))).rejects.toMatchObject({
      code: "musicAppShortLinkNotASong",
    });
    const again = recordedFetcher({
      "https://apple.co/": { status: 302, headers: { Location: "https://apple.co/y" } },
    });
    await expect(expandShortLink(again.fetch, short("https://apple.co/x"))).rejects.toMatchObject({
      code: "musicAppShortLinkNotASong",
    });
    expect(again.calls).toEqual(["https://apple.co/x"]);
  });
});
