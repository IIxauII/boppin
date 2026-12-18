import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BopAnswer } from "../src/app-answers";
import { resetBops } from "./bops";
import deezerBladeRunnerBluesJson from "./fixtures/deezer-track-blade-runner-blues.json?raw";
import itunesBladeRunnerBluesJson from "./fixtures/itunes-search-blade-runner-blues.json?raw";
import { appleHeld, HEALTHY, held, keptContext, recordedFetcher, testRouter } from "./helpers";
import { linesDrained } from "./lines";
import { SPOTIFY_LINK, DEEZER_LINK, APPLE_LINK } from "./song-links";
import { ORIGIN, BLADE_RUNNER_BLUES, bopsRequest, textBody, setup, save, linkOf } from "./app-bops-setup";

beforeEach(resetBops);

describe("POST /api/v1/bops", () => {
  it("makes a new song's bop: its short link, the song, the music apps in Germany's order with each link real or search, and a look running", async () => {
    const { post, settled } = setup();
    const response = await post(`${SPOTIFY_LINK}?si=abc`);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/u);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const answer = await response.clone().json<BopAnswer>();
    const { id } = answer.bop;
    expect(id).toMatch(/^[0-9A-Za-z]{8}$/u);
    expect(answer).toMatchObject({
      bop: {
        shortLink: `${ORIGIN}/s/${id}`,
        title: "Never Gonna Give You Up",
        artist: "Rick Astley",
        cover: "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673",
        shown: 5,
      },
      looking: true,
    });
    expect(answer.bop.musicApps.map((musicApp) => musicApp.id)).toEqual([
      "spotify",
      "youtube",
      "amazon",
      "apple",
      "deezer",
      "tidal",
      "soundcloud",
      "qobuz",
      "audiomack",
      "bandcamp",
      "qqmusic",
    ]);
    expect(linkOf(answer, "spotify")).toEqual({ id: "spotify", name: "Spotify", url: SPOTIFY_LINK, real: true });
    expect(linkOf(answer, "deezer")).toEqual({ id: "deezer", name: "Deezer", url: DEEZER_LINK, real: true });
    expect(linkOf(answer, "youtube")).toMatchObject({ id: "youtube", name: "YouTube Music", real: false });
    await save("../libs/bop/answers/saved/v1/bops/new-song.json", response, id);
    await settled();
  });
});

describe("a known song posted to /api/v1/bops", () => {
  it("answers a known song's bop without asking a music app, with the real links its look found and no look running", async () => {
    const fake = recordedFetcher(HEALTHY);
    const { post, settled } = setup(fake.fetch);
    const { bop } = await (await post(SPOTIFY_LINK)).json<BopAnswer>();
    await settled();
    await linesDrained();
    const asked = fake.calls.length;

    const response = await post(`${SPOTIFY_LINK}?si=another-share-token`);
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Boppin-Cache")).toBe("HIT");
    expect(fake.calls).toHaveLength(asked);
    const answer = await response.clone().json<BopAnswer>();
    expect(answer.looking).toBe(false);
    expect(answer.bop.id).toBe(bop.id);
    expect(linkOf(answer, "apple")).toEqual({ id: "apple", name: "Apple Music", url: APPLE_LINK, real: true });
    await save("../libs/bop/answers/saved/v1/bops/known-song.json", response, bop.id);
  });

  it("says a look is running to a second paste of the song while the first paste's look runs", async () => {
    const apple = appleHeld();
    const { post, settled } = setup(apple.fetch);
    const first = await (await post(SPOTIFY_LINK)).json<BopAnswer>();
    expect(first.looking).toBe(true);

    const response = await post(SPOTIFY_LINK);
    const answer = await response.clone().json<BopAnswer>();
    expect(response.headers.get("X-Boppin-Cache")).toBe("HIT");
    expect(answer.bop.id).toBe(first.bop.id);
    expect(answer.looking).toBe(true);
    expect(linkOf(answer, "apple")?.real).toBe(false);
    await save("../libs/bop/answers/saved/v1/bops/second-paste-while-looking.json", response, first.bop.id);

    apple.release();
    await settled();
  });
});

describe("the links a posted song's look finds", () => {
  it("answers the store listing's song, pasted from Deezer, once its look has found Apple Music's link", async () => {
    const fake = recordedFetcher({
      [`https://api.deezer.com/track/${BLADE_RUNNER_BLUES}`]: { body: deezerBladeRunnerBluesJson },
      "https://itunes.apple.com/search": { body: itunesBladeRunnerBluesJson },
    });
    const { post, settled } = setup(fake.fetch);
    const link = `https://www.deezer.com/track/${BLADE_RUNNER_BLUES}`;
    const { bop } = await (await post(link)).json<BopAnswer>();
    await settled();
    await linesDrained();

    const response = await post(link);
    const answer = await response.clone().json<BopAnswer>();
    expect(answer.looking).toBe(false);
    expect(answer.bop).toMatchObject({ title: "Blade Runner Blues", artist: "Vangelis", shown: 5 });
    expect(answer.bop.musicApps.filter((musicApp) => musicApp.real).map((musicApp) => musicApp.id)).toEqual([
      "apple",
      "deezer",
    ]);
    await save("../libs/bop/answers/saved/v1/bops/store-listing-song.json", response, bop.id);
  });

  it("leaves a search link for a music app that didn't answer during the look, with no look running after it", async () => {
    const down = { status: 500 };
    const { post, settled } = setup(
      recordedFetcher({ ...HEALTHY, "https://itunes.apple.com/search": down, "https://itunes.apple.com/lookup": down })
        .fetch,
    );
    const { bop } = await (await post(SPOTIFY_LINK)).json<BopAnswer>();
    await settled();
    await linesDrained();

    const response = await post(SPOTIFY_LINK);
    const answer = await response.clone().json<BopAnswer>();
    expect(answer.looking).toBe(false);
    expect(linkOf(answer, "apple")).toEqual({
      id: "apple",
      name: "Apple Music",
      url: "https://music.apple.com/de/search?term=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
      real: false,
    });
    await save("../libs/bop/answers/saved/v1/bops/music-app-not-answering.json", response, bop.id);
  });
});

describe("a post whose caller hangs up", () => {
  it("keeps the paste alive past a caller that hangs up, so trying again finds the bop at once", async () => {
    const spotify = held("https://open.spotify.com/");
    const router = testRouter(spotify.fetch);
    const { ctx, kept } = keptContext();
    const post = (context: ExecutionContext) => router.fetch(bopsRequest(textBody(SPOTIFY_LINK)), env, context);

    // Never awaited, as a share entry that gave up never reads it.
    void post(ctx);
    await vi.waitUntil(() => kept.length > 0);
    spotify.release();
    await Promise.all(kept);

    const again = createExecutionContext();
    const response = await post(again);
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Boppin-Cache")).toBe("HIT");
    await waitOnExecutionContext(again);
  });
});

describe("a post past the Visitor limit", () => {
  it("is no suggestion call: a visitor past the Visitor limit still makes a bop", async () => {
    const ip = crypto.randomUUID();
    const spent = [];
    for (let call = 0; call <= 60; call++) spent.push((await env.SUGGESTIONS.limit({ key: ip })).success);
    expect(spent.at(-1)).toBe(false);

    const router = testRouter(recordedFetcher(HEALTHY).fetch);
    const ctx = createExecutionContext();
    expect((await router.fetch(bopsRequest(textBody(SPOTIFY_LINK), { "CF-Connecting-IP": ip }), env, ctx)).status).toBe(
      200,
    );
    await waitOnExecutionContext(ctx);
  });
});
