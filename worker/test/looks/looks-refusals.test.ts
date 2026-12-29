import { beforeEach, describe, expect, it } from "vitest";
import { Refusal } from "@boppin/paste";
import { resetBops, matches } from "../bops";
import deezerNotFoundJson from "../fixtures/deezer-notfound.json?raw";
import deezerQuotaJson from "../fixtures/deezer-quota.json?raw";
import itunesSearch from "../fixtures/itunes-search.json";
import { failureOf, HEALTHY, type Recorded } from "../helpers";
import { SPOTIFY_LINK, DEEZER_LINK } from "../song-links";
import { NO_DEEZER_MATCH, setup, afterLook, outcomes } from "./looks-setup";

beforeEach(resetBops);

describe("a paste that can't be converted", () => {
  it("refuses a track link that points somewhere other than the music app", async () => {
    const poisoned = structuredClone(itunesSearch);
    for (const result of poisoned.results) result.trackViewUrl = "https://evil.example/phish?i=1";
    const { store, paste } = setup({
      ...HEALTHY,
      "https://itunes.apple.com/search": { body: JSON.stringify(poisoned) },
    });
    const after = await afterLook(store, await paste(SPOTIFY_LINK));
    expect(matches(after).apple).toBe("search");
    expect(after.links.every((link) => !link.url.includes("evil.example"))).toBe(true);
  });

  it.each([
    ["", 400, "emptyPasteBox"],
    ["hello there", 400, "notALink"],
    ["https://example.com/song", 422, "unknownSite"],
    ["https://tidal.com/browse/track/1", 422, "notASourceMusicApp"],
    ["https://open.spotify.com/album/6N9PS4QXF1D0OWPk0Sxtb4", 422, "notASong"],
  ])("rejects %j with %d %s", async (input, status, code) => {
    const { fake, paste } = setup();
    const error = await failureOf(paste(input));
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({ status, code });
    expect(fake.calls).toHaveLength(0);
  });

  it.each(["Bohemian Rhapsody Queen", "will.i.am", "example.com/song"])(
    "refuses the words %j as not a link: they are a song search, which the music app refuses before `paste`",
    async (input) => {
      const { fake, paste } = setup();
      const error = await failureOf(paste(input));
      expect(error).toBeInstanceOf(Refusal);
      expect(error).toMatchObject({
        status: 400,
        code: "notALink",
        values: {},
        pasteInstead: "songLink",
      });
      expect(fake.calls).toHaveLength(0);
    },
  );
});

describe("a pasted ISRC that can't be converted", () => {
  it("treats a malformed Deezer answer for an ISRC as a failing music app, not a miss", async () => {
    const { logged, paste } = setup({
      "https://api.deezer.com/track/isrc:": { body: JSON.stringify({ id: "x/../1", title: "Odd" }) },
    });
    const error = await failureOf(paste("GBARL0600786"));
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(Refusal);
    expect(logged).toContainEqual(expect.objectContaining({ event: "lookup_failed" }));
    expect(outcomes(logged)).toEqual([]);
  });

  it("says when no music app knows a pasted ISRC", async () => {
    const { paste } = setup({ "https://api.deezer.com/track/isrc:": { body: deezerNotFoundJson } });
    const error = await failureOf(paste("USXXX2600001"));
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({
      code: "isrcNotFound",
      values: { isrc: "USXXX2600001" },
      status: 404,
      pasteInstead: "songLink",
    });
  });
});

describe("a source music app that is down", () => {
  it("reports a source that is down with a message for the user", async () => {
    const { paste } = setup({ "https://open.spotify.com/": { status: 503 } });
    const error = await failureOf(paste(SPOTIFY_LINK));
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({ code: "musicAppNotAnswering", status: 502, values: {} });
  });

  it("reports a network failure of the source as a music app failure, not a message for the user", async () => {
    const { logged, paste } = setup(HEALTHY, {
      fetcher: () => Promise.reject(new TypeError("network down")),
    });
    const error = await failureOf(paste(DEEZER_LINK));
    expect(error).not.toBeInstanceOf(Refusal);
    expect(error).toMatchObject({ message: "network down" });
    expect(logged).toContainEqual({ event: "lookup_failed", error: "network down" });
  });

  it.each<[string, Recorded]>([
    ["HTTP 429", { status: 429, headers: { "Retry-After": "30" } }],
    ["HTTP 200 quota error", { body: deezerQuotaJson }],
  ])("reports Deezer %s as musicAppNotAnswering on direct track and ISRC pastes", async (_, response) => {
    const { paste } = setup({ "https://api.deezer.com/": response });
    for (const input of [DEEZER_LINK, "GBARL0600786"]) {
      const error = await failureOf(paste(input));
      expect(error).toBeInstanceOf(Refusal);
      expect(error).toMatchObject({ code: "musicAppNotAnswering", status: 502, values: {} });
    }
  });
});

describe("a paste with no ISRC makes no bop", () => {
  it("says boppin couldn't find the song when Deezer has no match, and stores nothing", async () => {
    const { store, paste } = setup({ ...HEALTHY, "https://api.deezer.com/search": { body: NO_DEEZER_MATCH } });
    const error = await failureOf(paste(SPOTIFY_LINK));
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({ code: "songNotFound", status: 404, values: {} });
    expect(await store.find({ pastedLink: SPOTIFY_LINK })).toBeNull();
    expect(await store.find({ track: { musicApp: "spotify", trackId: "4uLU6hMCjMI75M1A2tKUQC" } })).toBeNull();
  });

  it("says a music service isn't answering when Deezer fails, and stores nothing", async () => {
    const { logged, store, paste } = setup({ ...HEALTHY, "https://api.deezer.com/search": { status: 500 } });
    const error = await failureOf(paste(SPOTIFY_LINK));
    expect(error).toMatchObject({ code: "musicAppNotAnswering", status: 502, values: {} });
    expect(logged).toContainEqual(expect.objectContaining({ event: "target_failed", source: "deezer" }));
    expect(await store.find({ pastedLink: SPOTIFY_LINK })).toBeNull();
  });

  it("says boppin couldn't find the song when Spotify gives only a title, without asking Deezer", async () => {
    const titleOnly =
      '<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"state":{"data":{"entity":{"name":"Never Gonna Give You Up"}}}}}}</script>';
    const { fake, paste } = setup({
      "https://open.spotify.com/track/": { status: 403 },
      "https://open.spotify.com/embed/track/": { body: titleOnly },
    });
    expect(await failureOf(paste(SPOTIFY_LINK))).toMatchObject({ code: "songNotFound", values: {} });
    expect(fake.calls).toEqual([SPOTIFY_LINK, "https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC"]);
  });
});
