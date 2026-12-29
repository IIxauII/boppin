import { describe, expect, it } from "vitest";
import { Refusal } from "@boppin/paste";
import { deezerLook, searchSongs } from "../../src/music-apps/deezer";
import isrcJson from "../fixtures/deezer-isrc.json?raw";
import unreadableJson from "../fixtures/deezer-isrc-unreadable.json?raw";
import notFoundJson from "../fixtures/deezer-notfound.json?raw";
import quotaJson from "../fixtures/deezer-quota.json?raw";
import trackJson from "../fixtures/deezer-track.json?raw";
import { pastedSong, recordedFetcher, trackedBody, type Recorded } from "../helpers";
import { deezer, edited } from "./deezer";

const pasted = (url: string) => pastedSong("deezer", url);

const searchRow = (id: number, cover: string) => ({
  id,
  title: `Song ${id}`,
  artist: { name: "Artist" },
  album: { title: "Album", cover_medium: cover },
  isrc: `USAAA000000${id}`,
  duration: 200,
});

describe("Deezer look: the pasted track (recorded responses)", () => {
  it("reads the pasted track with its ISRC, and links to it", async () => {
    const { fake, look } = deezer({ "https://api.deezer.com/track/14408104": { body: trackJson } });
    const { meta, link } = await look.source(pasted("https://www.deezer.com/track/14408104"));
    expect(meta).toMatchObject({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      durationMs: 211_000,
      isrc: "GBARL0600786",
    });
    expect(meta.artworkUrl).toMatch(/^https:\/\/cdn-images\.dzcdn\.net\/images\/cover\/.+1000x1000/u);
    expect(link).toEqual({
      musicApp: "deezer",
      trackId: "14408104",
      url: "https://www.deezer.com/track/14408104",
      match: "source",
    });
    expect(fake.calls).toEqual(["https://api.deezer.com/track/14408104"]);
  });

  it("turns Deezer's 200-with-error body into a not-found message", async () => {
    const { look } = deezer({ "https://api.deezer.com/track/": { body: notFoundJson } });
    const track = pasted("https://www.deezer.com/track/99999999999999");
    await expect(look.source(track)).rejects.toMatchObject({
      code: "musicAppHasNoSong",
      values: { musicApp: "Deezer" },
    });
    await expect(look.source(track)).rejects.toBeInstanceOf(Refusal);
  });

  it("fails with the network's own error, not a message for the user", async () => {
    const down = new TypeError("network down");
    const { fake, look } = deezer({
      "https://api.deezer.com/track/": () => {
        throw down;
      },
    });
    await expect(look.source(pasted("https://www.deezer.com/track/14408104"))).rejects.toBe(down);
    expect(fake.calls).toEqual(["https://api.deezer.com/track/14408104"]);
  });

  it("fails, rather than missing, when Deezer answers 200 with something that isn't JSON", async () => {
    const { look } = deezer({ "https://api.deezer.com/track/": { body: "<html>" } });
    const failure = look.source(pasted("https://www.deezer.com/track/14408104"));
    await expect(failure).rejects.toThrow(`Unexpected token '<', "<html>" is not valid JSON`);
    await expect(failure).rejects.toBeInstanceOf(SyntaxError);
  });
});

describe("Deezer look: pasted track ISRC validation", () => {
  it("canonicalizes a hyphenated ISRC and drops a bogus ISRC", async () => {
    const hyphenated = deezer({
      "https://api.deezer.com/track/14408104": { body: edited(trackJson, { isrc: "US-S1Z-99-00001" }) },
    });
    expect((await hyphenated.look.source(pasted("https://www.deezer.com/track/14408104"))).meta.isrc).toBe(
      "USS1Z9900001",
    );

    for (const bogus of ["NONE", "000000000000"]) {
      const invalid = deezer({
        "https://api.deezer.com/track/14408104": { body: edited(trackJson, { isrc: bogus }) },
      });
      expect((await invalid.look.source(pasted("https://www.deezer.com/track/14408104"))).meta.isrc, bogus).toBeNull();
    }
  });
});

describe("Deezer look: an answer that isn't OK", () => {
  it("cancels the body of an answer that isn't OK, and still fails with Deezer's status", async () => {
    const body = trackedBody(["<html>Internal Server Error</html>"]);
    const look = deezerLook(() => Promise.resolve(new Response(body.stream, { status: 500 })));
    const failure = look.source(pasted("https://www.deezer.com/track/14408104"));
    await expect(failure).rejects.toThrow("Deezer answered 500");
    await expect(failure).rejects.not.toBeInstanceOf(Refusal);
    expect(body.cancelled()).toBe(true);
    expect(body.pulls()).toBe(0);
  });

  it.each<[string, Recorded]>([
    ["HTTP 429", { status: 429, headers: { "Retry-After": "30" } }],
    ["HTTP 200 quota error", { body: quotaJson }],
  ])("turns %s into musicAppNotAnswering on direct track and ISRC pastes", async (_, response) => {
    const { look } = deezer({ "https://api.deezer.com/": response });
    for (const call of [
      () => look.source(pasted("https://www.deezer.com/track/14408104")),
      () => look.isrc("GBARL0600786"),
    ]) {
      const pending = call();
      await expect(pending).rejects.toBeInstanceOf(Refusal);
      await expect(pending).rejects.toMatchObject({ code: "musicAppNotAnswering", values: {} });
    }
  });
});

describe("Deezer look: a pasted ISRC (recorded responses)", () => {
  it("finds the track, with a ref and a link to it", async () => {
    const { fake, look } = deezer({ "https://api.deezer.com/track/isrc:GBARL0600786": { body: isrcJson } });
    const { track, meta, link } = await look.isrc("GBARL0600786");
    expect(track).toEqual({
      kind: "track",
      musicApp: "deezer",
      id: "14408104",
      storefront: null,
      canonical: "https://www.deezer.com/track/14408104",
    });
    expect(meta).toMatchObject({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      durationMs: 211_000,
      isrc: "GBARL0600786",
    });
    expect(link).toEqual({
      musicApp: "deezer",
      trackId: "14408104",
      url: "https://www.deezer.com/track/14408104",
      match: "source",
    });
    expect(fake.calls).toEqual(["https://api.deezer.com/track/isrc:GBARL0600786"]);
  });

  it("takes an ISRC hit that can't be played: the song is still the one pasted", async () => {
    const { look } = deezer({ "https://api.deezer.com/track/isrc:": { body: unreadableJson } });
    expect(await look.isrc("GBARL9300135")).toMatchObject({
      track: { id: "15646529" },
      meta: { isrc: "GBARL9300135" },
    });
  });
});

describe("Deezer look: a pasted ISRC without a song Deezer can name", () => {
  it("says it couldn't find a song for an ISRC Deezer doesn't have", async () => {
    const { look } = deezer({ "https://api.deezer.com/track/isrc:": { body: notFoundJson } });
    const miss = look.isrc("XX0000000000");
    await expect(miss).rejects.toBeInstanceOf(Refusal);
    await expect(miss).rejects.toMatchObject({
      code: "isrcNotFound",
      values: { isrc: "XX0000000000" },
    });
  });

  it("fails, rather than missing, when Deezer answers with a malformed track ID", async () => {
    const malformed = JSON.stringify({ ...JSON.parse(isrcJson), id: "14408104/../1" });
    const { look } = deezer({ "https://api.deezer.com/track/isrc:": { body: malformed } });
    const answer = look.isrc("GBARL0600786");
    await expect(answer).rejects.toThrow('Deezer answered ISRC GBARL0600786 with track ID "14408104/../1"');
    await expect(answer).rejects.not.toBeInstanceOf(Refusal);
  });
});

describe("Deezer song search: cover validation", () => {
  it("drops off-host, relative, data:, and http covers while keeping artwork-host HTTPS covers", async () => {
    const valid = "https://cdn-images.dzcdn.net/images/cover/abc/250x250-000000-80-0-0.jpg";
    const fake = recordedFetcher({
      "https://api.deezer.com/search": {
        body: JSON.stringify({
          data: [
            searchRow(1, valid),
            searchRow(2, "https://evil.example/cover.jpg"),
            searchRow(3, "/images/cover.jpg"),
            searchRow(4, "data:image/png;base64,abc"),
            searchRow(5, "http://cdn-images.dzcdn.net/images/cover/abc/250x250.jpg"),
          ],
        }),
      },
    });

    const hits = await searchSongs(fake.fetch, "test song", 5);

    expect(hits.map((hit) => hit.cover)).toEqual([valid, null, null, null, null]);
  });
});
