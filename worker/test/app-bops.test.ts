import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Fetcher } from "../src/types";
import type { BopAnswer } from "../src/app-endpoints";
import { createRouter } from "../src/router";
import { resetBops, storedTables, testStart } from "./bops";
import deezerNotFoundJson from "./fixtures/deezer-notfound.json?raw";
import deezerSearchNoneJson from "./fixtures/deezer-search-none.json?raw";
import deezerBladeRunnerBluesJson from "./fixtures/deezer-track-blade-runner-blues.json?raw";
import itunesBladeRunnerBluesJson from "./fixtures/itunes-search-blade-runner-blues.json?raw";
import itunesSearchJson from "./fixtures/itunes-search.json?raw";
import { appleHeld, HEALTHY, held, keptContext, recordedFetcher, testRouter, type Recorded } from "./helpers";
import { linesDrained } from "./lines";
import { expectSavedAnswer } from "./saved-answers";

const ORIGIN = "https://boppin.de";
const SPOTIFY_LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
const DEEZER_LINK = "https://www.deezer.com/track/14408104";
const APPLE_LINK = "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421";
/** "Blade Runner Blues" by Vangelis on Deezer, the song the store listing's images show. */
const BLADE_RUNNER_BLUES = "691099";
/** A share ID is random: a saved answer holds this one in its place, so it changes only when the answer does. */
const SAVED_ID = "Ab3dE9xZ";

/** As a boppin app posts: `{text}` as JSON, from Germany. */
function bopsRequest(body: string, headers: Record<string, string> = {}): Request {
  return new Request(`${ORIGIN}/api/v1/bops`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body,
    cf: { country: "DE" },
  });
}

const textBody = (text: string) => JSON.stringify({ text });

function readRequest(id: string, headers: Record<string, string> = {}): Request {
  return new Request(`${ORIGIN}/api/v1/bops/${id}`, { headers, cf: { country: "DE" } });
}

/** `settled` waits for the work each request left running after its answer (`ctx.waitUntil`). */
function setup(
  fetcher: Fetcher = recordedFetcher(HEALTHY).fetch,
  options: Parameters<typeof testRouter>[1] = {},
): {
  post: (text: string) => Promise<Response>;
  read: (id: string, headers?: Record<string, string>) => Promise<Response>;
  settled: () => Promise<void>;
} {
  const router = testRouter(fetcher, options);
  const contexts: ExecutionContext[] = [];
  const send = (request: Request) => {
    const ctx = createExecutionContext();
    contexts.push(ctx);
    return router.fetch(request, env, ctx);
  };
  return {
    post: (text) => send(bopsRequest(textBody(text))),
    read: (id, headers) => send(readRequest(id, headers)),
    settled: async () => {
      await Promise.all(contexts.map((ctx) => waitOnExecutionContext(ctx)));
    },
  };
}

async function save(path: string, response: Response, id: string, request = "POST /api/v1/bops"): Promise<void> {
  const body = (await response.clone().text()).replaceAll(id, SAVED_ID);
  await expectSavedAnswer(path, { request, country: "DE", response: new Response(body, { status: response.status }) });
}

const savedRefusal = (code: string) =>
  `../libs/paste/answers/saved/v1/bops/${code.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}.json`;

const linkOf = (answer: BopAnswer, id: string) => answer.bop.musicApps.find((musicApp) => musicApp.id === id);

beforeEach(resetBops);

describe("POST /api/v1/bops", () => {
  it("makes a new song's bop: its short link, the song, the music apps in Germany's order with each link real or search, and a look running", async () => {
    const { post, settled } = setup();
    const response = await post(`${SPOTIFY_LINK}?si=abc`);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const answer = await response.clone().json<BopAnswer>();
    const { id } = answer.bop;
    expect(id).toMatch(/^[0-9A-Za-z]{8}$/);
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

describe("GET /api/v1/bops/<id>", () => {
  const savedRead = (name: string) => `../libs/bop/answers/saved/v1/bops/read/${name}.json`;
  const READ_REQUEST = `GET /api/v1/bops/${SAVED_ID}`;

  it("answers a known bop as making it does, asking no music app, with no look running", async () => {
    const fake = recordedFetcher(HEALTHY);
    const { post, read, settled } = setup(fake.fetch);
    const { bop } = await (await post(SPOTIFY_LINK)).json<BopAnswer>();
    await settled();
    await linesDrained();
    const made = await (await post(SPOTIFY_LINK)).json<BopAnswer>();
    const asked = fake.calls.length;

    const response = await read(bop.id);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.clone().json()).toEqual(made);
    expect(made.looking).toBe(false);
    expect(fake.calls).toHaveLength(asked);
    await save(savedRead("known-bop"), response, bop.id, READ_REQUEST);
  });

  it("starts a re-check of a due bop, as opening its bop page does, and not for a Preview bot", async () => {
    let clock = testStart();
    let itunes = JSON.stringify({ resultCount: 0, results: [] });
    const fake = recordedFetcher({ ...HEALTHY, "https://itunes.apple.com/search": () => ({ body: itunes }) });
    const { post, read, settled } = setup(fake.fetch, { now: () => clock });
    const { bop } = await (await post(SPOTIFY_LINK)).json<BopAnswer>();
    await settled();
    await linesDrained();
    itunes = itunesSearchJson;
    clock += 25 * 60 * 60 * 1000;
    const asked = fake.calls.length;

    const byBot = await (await read(bop.id, { "User-Agent": "WhatsApp/2.23.20.0 A" })).json<BopAnswer>();
    expect(byBot.looking).toBe(false);
    await settled();
    expect(fake.calls).toHaveLength(asked);

    const response = await read(bop.id, { "User-Agent": "boppin-ios" });
    const answer = await response.clone().json<BopAnswer>();
    expect(answer.looking).toBe(true);
    expect(linkOf(answer, "apple")?.real).toBe(false);
    await save(savedRead("starts-recheck"), response, bop.id, READ_REQUEST);
    await settled();
    expect(fake.calls.slice(asked)).toEqual([expect.stringContaining("https://itunes.apple.com/search")]);

    const after = await (await read(bop.id)).json<BopAnswer>();
    expect(after.looking).toBe(false);
    expect(linkOf(after, "apple")).toEqual({ id: "apple", name: "Apple Music", url: APPLE_LINK, real: true });
  });

  it("starts no second re-check: a read while one runs says a look is running and asks no music app", async () => {
    let clock = testStart();
    const fake = recordedFetcher({
      ...HEALTHY,
      "https://itunes.apple.com/search": { body: JSON.stringify({ resultCount: 0, results: [] }) },
    });
    let appleAnswers: Promise<void> = Promise.resolve();
    const fetch: Fetcher = async (url, init) => {
      if (url.startsWith("https://itunes.apple.com/")) await appleAnswers;
      return fake.fetch(url, init);
    };
    const { post, read, settled } = setup(fetch, { now: () => clock });
    const { bop } = await (await post(SPOTIFY_LINK)).json<BopAnswer>();
    await settled();
    await linesDrained();
    clock += 25 * 60 * 60 * 1000;
    let release: () => void = () => {};
    appleAnswers = new Promise((resolve) => (release = resolve));
    const asked = fake.calls.length;

    expect((await (await read(bop.id)).json<BopAnswer>()).looking).toBe(true);
    expect((await (await read(bop.id)).json<BopAnswer>()).looking).toBe(true);
    release();
    await settled();
    expect(fake.calls.slice(asked)).toEqual([expect.stringContaining("https://itunes.apple.com/search")]);
  });

  it("refuses a missing bop, and an ID that isn't a share ID, as noSuchBop, and leaves no bop behind", async () => {
    const fake = recordedFetcher({});
    const { read } = setup(fake.fetch);
    for (const id of ["AAAAAAAA", "nope"]) {
      const response = await read(id);
      expect(response.status, id).toBe(404);
      expect(response.headers.get("Content-Type"), id).toMatch(/^application\/json/);
      expect(response.headers.get("Cache-Control"), id).toBe("private, no-store");
      expect(await response.clone().json(), id).toMatchObject({
        refusal: { code: "noSuchBop", values: {}, canRetry: false },
      });
      if (id === "AAAAAAAA")
        await expectSavedAnswer(savedRead("no-such-bop"), { request: "GET /api/v1/bops/AAAAAAAA", response });
    }
    expect(fake.calls).toEqual([]);
    expect(await storedTables("AAAAAAAA")).toEqual([]);
  });

  it("only a GET, as a read starts a re-check", async () => {
    const router = testRouter(recordedFetcher(HEALTHY).fetch);
    for (const method of ["POST", "HEAD"]) {
      const response = await router.fetch(
        new Request(`${ORIGIN}/api/v1/bops/${SAVED_ID}`, { method }),
        env,
        createExecutionContext(),
      );
      expect(response.status, method).toBe(405);
      expect(response.headers.get("Allow"), method).toBe("GET");
    }
  });

  it("answers a store that fails as a refusal worth trying again, not boppin.de's error page", async () => {
    const fail = (): never => {
      throw new Error("no store");
    };
    const router = createRouter({ looksFor: fail, suggestFor: fail });
    const response = await router.fetch(readRequest(SAVED_ID), env, createExecutionContext());
    expect(response.status).toBe(502);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/);
    expect(await response.json()).toEqual({
      refusal: { code: "lookFailed", values: {}, canRetry: true, pasteInstead: null },
    });
  });
});

describe("a paste POST /api/v1/bops refuses", () => {
  const PASTE_SONG_LINK = {
    kind: "songLink",
    musicApps: [
      { id: "spotify", name: "Spotify" },
      { id: "apple", name: "Apple Music" },
      { id: "deezer", name: "Deezer" },
      { id: "audiomack", name: "Audiomack" },
      { id: "qqmusic", name: "QQ Music" },
      { id: "bandcamp", name: "Bandcamp" },
    ],
  };
  const PASTE_SONG_LINK_OR_SONG = { ...PASTE_SONG_LINK, kind: "songLinkOrSong" };

  // Every code a paste ends in. The others are no paste's: songSearchNeedsScript is the browser's
  // without a script, noSuchEndpoint and appTooOld any app endpoint's (app-endpoints.test.ts).
  it.each<
    [code: string, pasted: string, routes: Record<string, Recorded>, status: number, refusal: Record<string, unknown>]
  >([
    ["emptyPasteBox", "  ", {}, 400, { values: {}, canRetry: false, pasteInstead: PASTE_SONG_LINK_OR_SONG }],
    [
      "pasteTooLong",
      `${SPOTIFY_LINK}?${"x".repeat(2048)}`,
      {},
      400,
      { values: {}, canRetry: false, pasteInstead: PASTE_SONG_LINK },
    ],
    ["notALink", "never gonna give you up", {}, 400, { values: {}, canRetry: false, pasteInstead: PASTE_SONG_LINK }],
    [
      "boppinLinkNotABop",
      "https://boppin.de/privacy",
      {},
      400,
      { values: {}, canRetry: false, pasteInstead: PASTE_SONG_LINK },
    ],
    [
      "notASongLink",
      "https://open.spotify.com/",
      {},
      400,
      { values: { musicApp: "Spotify" }, canRetry: false, pasteInstead: null },
    ],
    ["unknownSite", "https://example.com/x", {}, 422, { values: {}, canRetry: false, pasteInstead: PASTE_SONG_LINK }],
    [
      "notASourceMusicApp",
      "https://tidal.com/browse/track/1",
      {},
      422,
      { values: { musicApp: "Tidal" }, canRetry: false, pasteInstead: PASTE_SONG_LINK },
    ],
    [
      "notASong",
      "https://open.spotify.com/album/6N9PS4QXF1D0OWPk0Sxtb4",
      {},
      422,
      { values: {}, canRetry: false, pasteInstead: null },
    ],
    ["noSuchBop", `${ORIGIN}/s/${SAVED_ID}`, {}, 404, { values: {}, canRetry: false, pasteInstead: PASTE_SONG_LINK }],
    [
      "musicAppShortLinkNotASong",
      "https://apple.co/rickroll",
      { "https://apple.co/rickroll": { status: 404 } },
      404,
      { values: {}, canRetry: false, pasteInstead: PASTE_SONG_LINK },
    ],
    [
      "musicAppHasNoSong",
      SPOTIFY_LINK,
      { "https://open.spotify.com/track/": { status: 404 } },
      404,
      { values: { musicApp: "Spotify" }, canRetry: false, pasteInstead: null },
    ],
    [
      "isrcNotFound",
      "USXXX2600001",
      { "https://api.deezer.com/track/isrc:": { body: deezerNotFoundJson } },
      404,
      { values: { isrc: "USXXX2600001" }, canRetry: false, pasteInstead: PASTE_SONG_LINK },
    ],
    [
      "songNotFound",
      SPOTIFY_LINK,
      { "https://api.deezer.com/search": { body: deezerSearchNoneJson } },
      404,
      { values: {}, canRetry: false, pasteInstead: null },
    ],
    [
      "musicAppNotAnswering",
      SPOTIFY_LINK,
      { "https://open.spotify.com/track/": { status: 500 } },
      502,
      { values: {}, canRetry: true, pasteInstead: null },
    ],
    // A step that fails without a Refusal: here Deezer's answer for an ISRC is malformed.
    [
      "lookFailed",
      "GBARL0600786",
      { "https://api.deezer.com/track/isrc:": { body: JSON.stringify({ id: "x/../1", title: "Odd" }) } },
      502,
      { values: {}, canRetry: true, pasteInstead: null },
    ],
  ])("%s, as its code, values and whether trying again can help", async (code, pasted, routes, status, refusal) => {
    const { post, settled } = setup(recordedFetcher({ ...HEALTHY, ...routes }).fetch);
    const response = await post(pasted);
    expect(response.status).toBe(status);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.clone().json()).toEqual({ refusal: { code, ...refusal } });
    await expectSavedAnswer(savedRefusal(code), { request: "POST /api/v1/bops", response });
    await settled();
  });

  it("a body that isn't {text} as nothing pasted, and one over 8 KiB as a paste too long", async () => {
    const router = testRouter(recordedFetcher(HEALTHY).fetch);
    const send = (body: string) => router.fetch(bopsRequest(body), env, createExecutionContext());
    for (const body of ["", "not json", "[]", JSON.stringify({ url: SPOTIFY_LINK }), JSON.stringify({ text: 42 })]) {
      expect(await (await send(body)).json(), body).toMatchObject({ refusal: { code: "emptyPasteBox" } });
    }
    expect(await (await send(textBody("x".repeat(9000)))).json()).toMatchObject({ refusal: { code: "pasteTooLong" } });
  });

  it("only a post, as any app endpoint", async () => {
    const router = testRouter(recordedFetcher(HEALTHY).fetch);
    const response = await router.fetch(new Request(`${ORIGIN}/api/v1/bops`), env, createExecutionContext());
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
    expect(await response.json()).toMatchObject({ refusal: { code: "noSuchEndpoint" } });
  });
});
