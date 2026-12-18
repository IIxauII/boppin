import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";
import blindingLigJson from "./fixtures/deezer-suggest-blinding-lig.json?raw";
import vangelisBladeJson from "./fixtures/deezer-suggest-vangelis-blade.json?raw";
import { inTurn, recordedFetcher, testRouter, type Routes } from "./helpers";
import { expectSavedAnswer } from "./saved-answers";
import type { SuggestionsAnswer } from "../src/app-answers";

const ORIGIN = "https://boppin.test";
const BLINDING_LIG = "https://api.deezer.com/search?q=blinding%20lig&limit=5";
const VANGELIS_BLADE = "https://api.deezer.com/search?q=vangelis%20blade&limit=5";
const SAVED = "../libs/paste/answers/saved/v1/suggestions";
const REQUEST = "POST /api/v1/suggestions";

function setup(routes: Routes = {}, options: { readonly now?: () => number } = {}) {
  const fake = recordedFetcher(routes);
  const logged: Array<Record<string, unknown>> = [];
  const router = testRouter(fake.fetch, { log: (entry) => void logged.push(entry), now: options.now });
  const request = async (path: string, init: RequestInit): Promise<Response> => {
    const ctx = createExecutionContext();
    const response = await router.fetch(new Request(`${ORIGIN}${path}`, init), env, ctx);
    await waitOnExecutionContext(ctx);
    return response;
  };
  const suggestions = (text: string, visitor: string = crypto.randomUUID()) =>
    request("/api/v1/suggestions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": visitor },
      body: JSON.stringify({ text }),
    });
  return { suggestions, request, calls: fake.calls, logged };
}

describe("POST /api/v1/suggestions", () => {
  it("answers words with up to five songs, each with what the boppin app shows and the link it pastes when picked", async () => {
    const { suggestions, calls } = setup({ [BLINDING_LIG]: { body: blindingLigJson } });

    const response = await suggestions("blinding lig");

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/u);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(calls).toEqual([BLINDING_LIG]);
    const answer = await response.clone().json<SuggestionsAnswer>();
    expect(answer.kind).toBe("words");
    expect(answer.songs.map((song) => `${song.title} – ${song.artist}`)).toEqual([
      "Blinding Lights – The Weeknd",
      "Blinding Lights – Emily Dawn",
      "Blinding Lights (Country Version) – Tebey",
      "Blinding Lights (Acoustic Version) – Victoria Voss",
      "Blinding Lights – Loi",
    ]);
    expect(answer.songs[0]).toEqual({
      link: "https://www.deezer.com/track/908604612",
      title: "Blinding Lights",
      artist: "The Weeknd",
      album: null,
      cover: "https://cdn-images.dzcdn.net/images/cover/fd00ebd6d30d7253f813dba3bb1c66a9/250x250-000000-80-0-0.jpg",
    });
    await expectSavedAnswer(`${SAVED}/words.json`, { request: REQUEST, response });
  });

  it("answers the store listing's Song search with the listing's song first", async () => {
    const { suggestions } = setup({ [VANGELIS_BLADE]: { body: vangelisBladeJson } });

    const response = await suggestions("vangelis blade");

    expect(response.status).toBe(200);
    const answer = await response.clone().json<SuggestionsAnswer>();
    expect(answer.songs).toHaveLength(5);
    expect(answer.songs[0]).toMatchObject({
      link: "https://www.deezer.com/track/691099",
      title: "Blade Runner Blues",
      artist: "Vangelis",
    });
    expect(new Set(answer.songs.map((song) => song.artist))).toEqual(new Set(["Vangelis"]));
    await expectSavedAnswer(`${SAVED}/vangelis-blade.json`, { request: REQUEST, response });
  });
});

describe("words POST /api/v1/suggestions finds no songs for", () => {
  it("answers words Deezer finds nothing for with no songs", async () => {
    const { suggestions } = setup({
      "https://api.deezer.com/search?q=zzqxv%20blorp&limit=5": { body: '{"data":[],"total":0}' },
    });

    const response = await suggestions("zzqxv blorp");

    expect(response.status).toBe(200);
    expect(await response.clone().json()).toEqual({ kind: "words", songs: [] });
    await expectSavedAnswer(`${SAVED}/none-found.json`, { request: REQUEST, response });
  });

  it("refuses fewer than three letters, saying how many a song search needs, asking Deezer nothing", async () => {
    const { suggestions, calls } = setup();

    const response = await suggestions("  ab  ");

    expect(response.status).toBe(400);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.clone().json()).toEqual({
      refusal: { code: "songSearchShort", values: { letters: "3" }, canRetry: false, pasteInstead: null },
    });
    expect(calls).toEqual([]);
    await expectSavedAnswer(`${SAVED}/too-few-letters.json`, { request: REQUEST, response });
  });

  it("refuses an empty Paste box, and a body that isn't { text }, as too few letters", async () => {
    const { suggestions, request } = setup();
    const post = (body: string) =>
      request("/api/v1/suggestions", { method: "POST", headers: { "Content-Type": "application/json" }, body });

    for (const response of [
      await suggestions(""),
      await post("never gonna"),
      await post('{"text":42}'),
      await post("[]"),
    ]) {
      expect(await response.json()).toMatchObject({ refusal: { code: "songSearchShort" } });
    }
  });
});

describe("a link or an ISRC posted to /api/v1/suggestions", () => {
  it("answers a link with its kind and no songs, asking Deezer nothing, so the boppin app shows its Bop this link row", async () => {
    const { suggestions, calls } = setup();

    const response = await suggestions("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC");

    expect(response.status).toBe(200);
    expect(await response.clone().json()).toEqual({ kind: "link", songs: [] });
    expect(calls).toEqual([]);
    await expectSavedAnswer(`${SAVED}/link.json`, { request: REQUEST, response });
  });

  it("answers a bare host and path boppin reads as a link, and one it can't read as words, as the browser's rows do", async () => {
    const { suggestions } = setup({
      "https://api.deezer.com/search?q=example.com%2Fsong&limit=5": { body: '{"data":[]}' },
    });

    expect(await (await suggestions("deezer.com/track/908604612")).json()).toEqual({ kind: "link", songs: [] });
    expect(await (await suggestions("example.com/song")).json()).toEqual({ kind: "words", songs: [] });
  });

  it("answers a link boppin would refuse to bop as a link too: bopping it says why", async () => {
    const { suggestions } = setup();

    expect(await (await suggestions("https://example.com/song")).json()).toEqual({ kind: "link", songs: [] });
  });

  it("answers an ISRC with its kind and no songs", async () => {
    const { suggestions, calls } = setup();

    const response = await suggestions("isrc: usug1-19-04206");

    expect(response.status).toBe(200);
    expect(await response.clone().json()).toEqual({ kind: "isrc", songs: [] });
    expect(calls).toEqual([]);
    await expectSavedAnswer(`${SAVED}/isrc.json`, { request: REQUEST, response });
  });
});

describe("POST /api/v1/suggestions while the Song search is down", () => {
  it("refuses while the Song search is down, saying trying again can help", async () => {
    const { suggestions } = setup({
      [BLINDING_LIG]: () => {
        throw new Error("Deezer didn't answer");
      },
    });

    const response = await suggestions("blinding lig");

    expect(response.status).toBe(503);
    expect(await response.clone().json()).toEqual({
      refusal: { code: "songSearchDown", values: {}, canRetry: true, pasteInstead: null },
    });
    await expectSavedAnswer(`${SAVED}/song-search-down.json`, { request: REQUEST, response });
  });

  it("refuses as down while Deezer throttles boppin, asking it nothing until its Retry-After is over", async () => {
    let now = 1_000_000;
    const { suggestions, calls } = setup(
      { [BLINDING_LIG]: { status: 429, headers: { "Retry-After": "30" } } },
      { now: () => now },
    );
    await suggestions("blinding lig");

    now += 29_000;
    const during = await suggestions("blinding lig");

    expect(await during.json()).toMatchObject({ refusal: { code: "songSearchDown", canRetry: true } });
    expect(calls).toEqual([BLINDING_LIG]);
  });
});

describe("the limit POST /api/v1/suggestions shares with the browser", () => {
  it("refuses the 61st suggestion call in a minute, counting the browser's and the boppin app's together, asking Deezer nothing", async () => {
    const { suggestions, request, calls } = setup({ [BLINDING_LIG]: { body: blindingLigJson } });
    const visitor = crypto.randomUUID();
    const fromBrowser = () =>
      request("/api/v1/suggestion-rows", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "CF-Connecting-IP": visitor },
        body: "q=blinding+lig",
      });
    for (let i = 0; i < 30; i++) expect((await fromBrowser()).status).toBe(200);
    for (let i = 0; i < 30; i++) expect((await suggestions("blinding lig", visitor)).status).toBe(200);

    const response = await suggestions("blinding lig", visitor);

    expect(response.status).toBe(429);
    expect(await response.clone().json()).toEqual({
      refusal: { code: "songSearchLimit", values: {}, canRetry: true, pasteInstead: null },
    });
    expect(calls).toHaveLength(60);
    expect((await fromBrowser()).status).toBe(429);
    expect((await suggestions("blinding lig")).status).toBe(200);
    await expectSavedAnswer(`${SAVED}/visitor-limit.json`, { request: REQUEST, response });
  });
});

describe("the typed words in the logs", () => {
  it("never logs the typed words: not when songs are found, not in Deezer's error, not from a body that isn't JSON", async () => {
    const consoleLines: (readonly unknown[])[] = [];
    for (const method of ["log", "info", "warn", "error", "debug"] as const)
      vi.spyOn(console, method).mockImplementation((...args: readonly unknown[]) => void consoleLines.push(args));
    const { suggestions, request, logged } = setup({
      [BLINDING_LIG]: inTurn(
        () => ({ body: blindingLigJson }),
        () => {
          throw new Error(`fetch to ${BLINDING_LIG} failed for "blinding lig"`);
        },
      ),
    });

    await suggestions("blinding lig");
    await suggestions("blinding lig");
    await request("/api/v1/suggestions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "blinding lig",
    });

    expect(logged).toEqual([
      { event: "song_suggest", chars: 12, hits: 5 },
      {
        event: "song_suggest_failed",
        chars: 12,
        error: 'fetch to https://api.deezer.com/search?q=<words>&limit=5 failed for "<words>"',
      },
    ]);
    expect(JSON.stringify(consoleLines)).not.toMatch(/blinding/iu);
    vi.restoreAllMocks();
  });
});
