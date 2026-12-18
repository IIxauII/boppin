import { beforeEach, describe, expect, it } from "vitest";
import { resetBops, testStart } from "./bops";
import searchPageHtml from "./fixtures/apple-search.html?raw";
import songPageHtml from "./fixtures/apple-song.html?raw";
import itunesSearchJson from "./fixtures/itunes-search.json?raw";
import { failureOf, HEALTHY, type Recorded } from "./helpers";
import { SPOTIFY_LINK, DEEZER_LINK, APPLE_LINK } from "./song-links";
import { setup, afterLook, outcomes, matches } from "./looks-setup";

beforeEach(resetBops);

describe("pasting an apple.co link", () => {
  it("converts an apple.co link into the bop its long link makes, and answers the long link from it", async () => {
    // The redirect has the shape recorded from apple.co/sagharbor, pointed at the song the fixtures hold.
    const landsOn = `${APPLE_LINK.replace("music.apple.com", "geo.music.apple.com")}?app=music&ls=1`;
    const routes = { ...HEALTHY, "https://apple.co/rickroll": { status: 302, headers: { Location: landsOn } } };
    const { fake, store, paste } = setup(routes);
    const result = await paste("https://apple.co/rickroll");
    expect(result.bop.recording).toMatchObject({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      isrc: "GBARL0600786",
    });
    expect(matches(result.bop)).toMatchObject({ apple: "source" });
    expect(result.bop.links.find((link) => link.musicApp === "apple")).toMatchObject({ trackId: "1559885421" });

    await afterLook(store, result);
    const calls = fake.calls.length;
    for (const link of [APPLE_LINK, "https://apple.co/rickroll"]) {
      expect(await paste(link)).toMatchObject({
        bop: { recording: { id: result.bop.recording.id } },
        cached: true,
        upstreamCalls: 0,
      });
    }
    expect(fake.calls).toHaveLength(calls);
  });
});

describe("an apple.co link that makes no bop", () => {
  it("refuses an apple.co link that lands on an album, and makes no bop", async () => {
    const album =
      "https://music.apple.com/us/album/that-guy-single/6781040566?app=music&ls=1&itscg=80005&itsct=sng_tyler_thatguy_062426";
    const { fake, paste } = setup({
      ...HEALTHY,
      "https://apple.co/thatguy": { status: 302, headers: { Location: album } },
    });
    expect(await failureOf(paste("https://apple.co/thatguy"))).toMatchObject({ code: "notASong" });
    expect(fake.calls).toEqual(["https://apple.co/thatguy"]);
  });

  it("says a music service isn't answering when apple.co refuses, remembers neither that nor a dead link, and makes the bop once it answers", async () => {
    const landsOn = `${APPLE_LINK.replace("music.apple.com", "geo.music.apple.com")}?app=music&ls=1`;
    const answers = [
      { status: 429 },
      { status: 503 },
      { status: 404 },
      { status: 302, headers: { Location: landsOn } },
    ];
    const { fake, paste } = setup({
      ...HEALTHY,
      "https://apple.co/rickroll": () => answers.shift()!,
    });
    const asked = () => fake.calls.filter((url) => url === "https://apple.co/rickroll").length;

    const unavailable = { code: "musicAppNotAnswering", status: 502, values: {} };
    expect(await failureOf(paste("https://apple.co/rickroll"))).toMatchObject(unavailable);
    expect(await failureOf(paste("https://apple.co/rickroll"))).toMatchObject(unavailable);
    expect(await failureOf(paste("https://apple.co/rickroll"))).toMatchObject({
      code: "musicAppShortLinkNotASong",
      values: {},
    });
    expect(asked()).toBe(3);

    const result = await paste("https://apple.co/rickroll");
    expect(asked()).toBe(4);
    expect(result).toMatchObject({ cached: false, bop: { recording: { isrc: "GBARL0600786" } } });
  });
});

describe("the iTunes API throttling a look", () => {
  it("reads Apple's public pages after the answer when the iTunes API throttles, then stops asking the API", async () => {
    const { fake, logged, store, paste } = setup({
      ...HEALTHY,
      "https://itunes.apple.com/search": { status: 429, headers: { "Retry-After": "30" } },
      "https://itunes.apple.com/lookup": { status: 429, headers: { "Retry-After": "30" } },
      "https://music.apple.com/de/search": { body: searchPageHtml },
      "https://music.apple.com/de/song/": { body: songPageHtml },
    });
    const first = await paste(SPOTIFY_LINK);
    expect(first.upstreamCalls).toBe(2);
    expect(matches(await afterLook(store, first)).apple).toBe("fuzzy");
    expect(fake.calls.filter((url) => url.startsWith("https://itunes.apple.com/"))).toHaveLength(1);
    expect(logged).toContainEqual({ event: "itunes_throttled", retryAfterSeconds: 30 });

    // A second, different link in the same isolate goes straight to the pages.
    await resetBops();
    const second = await paste(DEEZER_LINK);
    expect(matches(await afterLook(store, second)).apple).toBe("fuzzy");
    expect(fake.calls.filter((url) => url.startsWith("https://itunes.apple.com/"))).toHaveLength(1);
  });
});

describe("Apple failing after a paste's answer", () => {
  it("keeps Apple's search link when Apple fails after the answer, and looks again ten minutes later", async () => {
    let clock = testStart();
    let itunes: Recorded = { status: 500 };
    const { fake, logged, store, paste } = setup(
      {
        ...HEALTHY,
        "https://itunes.apple.com/search": () => itunes,
        "https://music.apple.com/": { status: 500 },
      },
      { now: () => clock },
    );
    const first = await paste(SPOTIFY_LINK);
    expect(matches(await afterLook(store, first)).apple).toBe("search");
    expect(outcomes(logged).at(-1)).toEqual({ event: "looked", id: first.bop.recording.id, found: [], failed: true });

    // Inside the 10-minute retry window, a paste asks nobody and looks for nothing.
    const calls = fake.calls.length;
    clock += 9 * 60 * 1000;
    expect(await paste(SPOTIFY_LINK)).toMatchObject({ cached: true, upstreamCalls: 0, look: null });
    expect(fake.calls.length).toBe(calls);

    // Past it, the same paste still answers at once, and finds Apple after the answer.
    itunes = { body: itunesSearchJson };
    clock += 2 * 60 * 1000;
    logged.length = 0;
    const second = await paste(SPOTIFY_LINK);
    expect(second).toMatchObject({
      bop: { recording: { id: first.bop.recording.id } },
      cached: true,
      upstreamCalls: 0,
    });
    expect(matches(second.bop).apple).toBe("search");
    expect(matches(await afterLook(store, second)).apple).toBe("fuzzy");
    expect(fake.calls.slice(calls)).toEqual([expect.stringContaining("https://itunes.apple.com/search")]);
    expect(outcomes(logged)).toEqual([
      { event: "rechecked", id: first.bop.recording.id, found: ["apple"], failed: false },
    ]);
  });
});
