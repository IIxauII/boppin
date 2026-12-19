import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { HEALTHY, madeId, recordedFetcher, testRouter } from "./helpers";
import { expectExact, schemaOf } from "./answer-schemas";
import { listWith } from "./matchers";
import { expectSavedAnswer, expectSavedMessage } from "./saved-answers";
import { REFUSAL_ANSWER, refused } from "@boppin/paste";
import type { MusicAppsAnswer } from "@boppin/catalog";
import { refusalAnswer } from "../src/app-answers";
import { listenTo, resetBops, storedTables } from "./bops";
import { linesDrained } from "./lines";
import { musicBrainzHeld } from "./musicbrainz";
import musicBrainzJson from "./fixtures/musicbrainz-isrc.json?raw";
import { SPOTIFY_LINK } from "./song-links";

beforeEach(resetBops);

const ORIGIN = "https://boppin.test";

async function request(
  path: string,
  init: RequestInit & { readonly country?: string; readonly endedVersions?: ReadonlySet<string> } = {},
): Promise<Response> {
  const router = testRouter(recordedFetcher(HEALTHY).fetch, { endedVersions: init.endedVersions });
  const ctx = createExecutionContext();
  const response = await router.fetch(
    new Request(`${ORIGIN}${path}`, { ...init, cf: { country: init.country } }),
    env,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return response;
}

const ids = (answer: MusicAppsAnswer) => answer.musicApps.map((musicApp) => musicApp.id);

describe("GET /api/v1/music-apps", () => {
  it("answers the music apps in the bop page's order for Germany, five before More apps", async () => {
    const response = await request("/api/v1/music-apps", { country: "DE" });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/u);
    const answer = await response.clone().json<MusicAppsAnswer>();
    expect(answer.shown).toBe(5);
    expect(ids(answer)).toEqual([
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
    expect(answer.musicApps[0]).toEqual({ id: "spotify", name: "Spotify" });
    await expectSavedAnswer("../libs/catalog/answers/saved/v1/music-apps/DE.json", {
      request: "GET /api/v1/music-apps",
      country: "DE",
      response,
    });
  });

  it("takes only GET and HEAD, refusing anything else as an address no endpoint answers", async () => {
    const response = await request("/api/v1/music-apps", { method: "POST" });
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, HEAD");
    expect(await response.json()).toEqual({
      refusal: { code: "noSuchEndpoint", values: {}, canRetry: false, pasteInstead: null },
    });
  });
});

describe("GET /api/v1/music-apps from France", () => {
  it("answers France's order, Deezer second", async () => {
    const response = await request("/api/v1/music-apps", { country: "FR" });
    const answer = await response.clone().json<MusicAppsAnswer>();
    expect(ids(answer)).toEqual([
      "spotify",
      "deezer",
      "youtube",
      "apple",
      "amazon",
      "qobuz",
      "tidal",
      "soundcloud",
      "audiomack",
      "bandcamp",
      "qqmusic",
    ]);
    await expectSavedAnswer("../libs/catalog/answers/saved/v1/music-apps/FR.json", {
      request: "GET /api/v1/music-apps",
      country: "FR",
      response,
    });
  });
});

describe("a refusal from an app endpoint", () => {
  it("is the code, the values its text needs, whether trying again can help, and the music apps the Paste box hint names: no text", async () => {
    const response = refusalAnswer("/api/v1/bops", refused("notASourceMusicApp", { musicApp: "Amazon Music" }), [
      { id: "spotify" },
      { id: "apple" },
    ]);
    expect(response.status).toBe(422);
    expectExact(REFUSAL_ANSWER, await response.clone().json(), "notASourceMusicApp");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      refusal: {
        code: "notASourceMusicApp",
        values: { musicApp: "Amazon Music" },
        canRetry: false,
        pasteInstead: {
          kind: "songLink",
          musicApps: [
            { id: "spotify", name: "Spotify" },
            { id: "apple", name: "Apple Music" },
          ],
        },
      },
    });
  });

  it("says when trying again can help", async () => {
    const response = refusalAnswer("/api/v1/bops", refused("musicAppNotAnswering"), []);
    expect(response.status).toBe(502);
    expectExact(REFUSAL_ANSWER, await response.clone().json(), "musicAppNotAnswering");
    expect(await response.json()).toEqual({
      refusal: { code: "musicAppNotAnswering", values: {}, canRetry: true, pasteInstead: null },
    });
  });
});

describe("an ended version", () => {
  const ended = { endedVersions: new Set(["/api/v1/music-apps"]) };

  it("answers 410 appTooOld, so the boppin app says to update boppin", async () => {
    const response = await request("/api/v1/music-apps", { ...ended, country: "DE" });
    expect(response.status).toBe(410);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/u);
    expect(await response.json()).toEqual({
      refusal: { code: "appTooOld", values: {}, canRetry: false, pasteInstead: null },
    });
  });

  it("answers so at every address and method under the ended version, and leaves the others be", async () => {
    for (const [path, method] of [
      ["/api/v1/music-apps", "POST"],
      ["/api/v1/music-apps/anything", "GET"],
    ] as const) {
      const response = await request(path, { ...ended, method });
      expect(response.status, `${method} ${path}`).toBe(410);
    }
    expect((await request("/api/v1/music-apps-and-more", ended)).status).toBe(404);
    expect((await request("/api/v1/music-apps", { endedVersions: new Set(["/api/v2/music-apps"]) })).status).toBe(200);
  });
});

describe("an address under /api/ that no endpoint answers", () => {
  it("answers the noSuchEndpoint refusal, not the 404 page", async () => {
    const response = await request("/api/v1/no-such-endpoint");
    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/u);
    expect(await response.clone().json()).toEqual({
      refusal: { code: "noSuchEndpoint", values: {}, canRetry: false, pasteInstead: null },
    });
    await expectSavedAnswer("../libs/paste/answers/saved/v1/no-such-endpoint.json", {
      request: "GET /api/v1/no-such-endpoint",
      response,
    });
  });

  it("answers the same to a post, under no version and under a version that doesn't exist", async () => {
    for (const [path, method] of [
      ["/api/v1/no-such-endpoint", "POST"],
      ["/api/no-such-endpoint", "GET"],
      ["/api/", "GET"],
      ["/api/v1/bop-pages/AAAAAAAA/no-such-endpoint", "GET"],
      ["/api/v9/music-apps", "GET"],
    ] as const) {
      const response = await request(path, { method });
      expect(response.status, `${method} ${path}`).toBe(404);
      expect(await response.json(), `${method} ${path}`).toMatchObject({ refusal: { code: "noSuchEndpoint" } });
    }
  });
});

async function paste(link: string): Promise<string> {
  const response = await request("/api/v1/paste", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ url: link }).toString(),
  });
  return madeId(response);
}

async function listen(path: string): Promise<{ messages: unknown[]; closed: Promise<void> }> {
  const response = await request(path, { headers: { Upgrade: "websocket" } });
  expect(response.status).toBe(101);
  const { messages, closed } = listenTo(response.webSocket!);
  const schema = schemaOf(path, response.status);
  const checked = async () => {
    await closed;
    if (schema !== null) for (const message of messages) expectExact(schema, message, path);
  };
  return { messages, closed: checked() };
}

describe("GET /api/v1/bops/<id>/live", () => {
  it("sends the bop's real links, then each new one, then done, naming each music app by its id as a bop does", async () => {
    const musicBrainz = musicBrainzHeld({ GBARL0600786: { body: musicBrainzJson } });
    const id = await paste(SPOTIFY_LINK);
    const live = await listen(`/api/v1/bops/${id}/live`);

    musicBrainz.release();
    await linesDrained();
    await live.closed;
    expect(live.messages).toHaveLength(3);
    const [snapshot, link, done] = live.messages;
    expect(snapshot).toEqual({
      type: "snapshot",
      links: [
        { id: "apple", url: "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421" },
        { id: "deezer", url: "https://www.deezer.com/track/14408104" },
        { id: "spotify", url: SPOTIFY_LINK },
      ],
    });
    expect(link).toEqual({
      type: "link",
      links: [
        { id: "youtube", url: "https://music.youtube.com/watch?v=Om61naQC8is" },
        { id: "tidal", url: "https://tidal.com/track/490851477" },
      ],
    });
    expect(done).toEqual({ type: "done" });
    for (const [name, message] of Object.entries({ snapshot, link, done })) {
      await expectSavedMessage(`../libs/bop/answers/saved/v1/bops/live/${name}.json`, {
        request: "GET /api/v1/bops/<id>/live",
        message,
      });
    }
  });
});

describe("a look both the boppin app and the bop page listen to", () => {
  it("leaves boppin.de's bop page listening to the same look its own messages, naming the music app as musicApp", async () => {
    const musicBrainz = musicBrainzHeld({ GBARL0600786: { body: musicBrainzJson } });
    const id = await paste(SPOTIFY_LINK);
    const page = await listen(`/api/v1/bop-pages/${id}/live`);
    const boppinApp = await listen(`/api/v1/bops/${id}/live`);

    musicBrainz.release();
    await linesDrained();
    await Promise.all([page.closed, boppinApp.closed]);
    expect(page.messages).toEqual([
      { type: "snapshot", links: listWith({ musicApp: "spotify", url: SPOTIFY_LINK }) },
      {
        type: "link",
        links: [expect.objectContaining({ musicApp: "youtube" }), expect.objectContaining({ musicApp: "tidal" })],
      },
      { type: "done" },
    ]);
    expect(boppinApp.messages).toEqual([
      { type: "snapshot", links: listWith({ id: "spotify", url: SPOTIFY_LINK }) },
      { type: "link", links: [expect.objectContaining({ id: "youtube" }), expect.objectContaining({ id: "tidal" })] },
      { type: "done" },
    ]);
  });
});

describe("a socket GET /api/v1/bops/<id>/live refuses", () => {
  it("refuses a request that isn't a socket's, and any method but GET, as noSuchEndpoint", async () => {
    const id = await paste(SPOTIFY_LINK);
    const plain = await request(`/api/v1/bops/${id}/live`);
    expect(plain.status).toBe(426);
    expect(plain.headers.get("Upgrade")).toBe("websocket");
    expect(await plain.json()).toMatchObject({ refusal: { code: "noSuchEndpoint" } });
    const posted = await request(`/api/v1/bops/${id}/live`, { method: "POST", headers: { Upgrade: "websocket" } });
    expect(posted.status).toBe(405);
    expect(posted.headers.get("Allow")).toBe("GET");
  });

  it("refuses a missing bop, and an ID that isn't a share ID, as noSuchBop, and leaves no bop behind", async () => {
    for (const id of ["AAAAAAAA", "nope"]) {
      const response = await request(`/api/v1/bops/${id}/live`, { headers: { Upgrade: "websocket" } });
      expect(response.status, id).toBe(404);
      expect(response.headers.get("Content-Type"), id).toMatch(/^application\/json/u);
      expect(await response.clone().json(), id).toMatchObject({
        refusal: { code: "noSuchBop", values: {}, canRetry: false },
      });
    }
    await expectSavedAnswer("../libs/bop/answers/saved/v1/bops/live/no-such-bop.json", {
      request: "GET /api/v1/bops/AAAAAAAA/live",
      response: await request("/api/v1/bops/AAAAAAAA/live", { headers: { Upgrade: "websocket" } }),
    });
    expect(await storedTables("AAAAAAAA")).toEqual([]);
  });
});
