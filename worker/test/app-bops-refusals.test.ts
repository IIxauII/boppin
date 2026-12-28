import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import deezerNotFoundJson from "./fixtures/deezer-notfound.json?raw";
import deezerSearchNoneJson from "./fixtures/deezer-search-none.json?raw";
import { HEALTHY, recordedFetcher, testRouter, type Recorded, type Routes } from "./helpers";
import { expectSavedAnswer } from "./saved-answers";
import { SPOTIFY_LINK } from "./song-links";
import { ORIGIN, SAVED_ID, bopsRequest, textBody, setup } from "./app-bops-setup";

beforeEach(resetBops);

const savedRefusal = (code: string) =>
  `../libs/paste/answers/saved/v1/bops/${code.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)}.json`;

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

const REFUSED: Array<
  [code: string, pasted: string, routes: Record<string, Recorded>, status: number, refusal: Record<string, unknown>]
> = [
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
  [
    "lookFailed",
    "GBARL0600786",
    { "https://api.deezer.com/track/isrc:": { body: JSON.stringify({ id: "x/../1", title: "Odd" }) } },
    502,
    { values: {}, canRetry: true, pasteInstead: null },
  ],
];

describe("a paste POST /api/v1/bops refuses", () => {
  it.each(REFUSED)(
    "%s, as its code, values and whether trying again can help",
    async (code, pasted, routes: Routes, status, refusal: Readonly<Record<string, unknown>>) => {
      const { post, settled } = setup(recordedFetcher({ ...HEALTHY, ...routes }).fetch);
      const response = await post(pasted);
      expect(response.status).toBe(status);
      expect(response.headers.get("Content-Type")).toMatch(/^application\/json/u);
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await response.clone().json()).toEqual({ refusal: { code, ...refusal } });
      await expectSavedAnswer(savedRefusal(code), { request: "POST /api/v1/bops", response });
      await settled();
    },
  );

  it("a body that isn't {text} as nothing pasted, accepts a 12 KiB escaped JSON body, and refuses one over 16 KiB as a paste too long", async () => {
    const router = testRouter(recordedFetcher(HEALTHY).fetch);
    const send = (body: string) => router.fetch(bopsRequest(body), env, createExecutionContext());
    for (const body of ["", "not json", "[]", JSON.stringify({ url: SPOTIFY_LINK }), JSON.stringify({ text: 42 })]) {
      expect(await (await send(body)).json(), body).toMatchObject({ refusal: { code: "emptyPasteBox" } });
    }
    const escapedTwelveKb = `{"text":"${"\\u0020".repeat(2048)}"}`;
    expect(escapedTwelveKb.length).toBeGreaterThan(12 * 1024);
    expect(await (await send(escapedTwelveKb)).json()).toMatchObject({ refusal: { code: "emptyPasteBox" } });
    expect(await (await send(`{"text":"   "${" ".repeat(17_000)}}`)).json()).toMatchObject({
      refusal: { code: "pasteTooLong" },
    });
    expect(await (await send(textBody("x".repeat(17_000)))).json()).toMatchObject({
      refusal: { code: "pasteTooLong" },
    });
  });

  it("only a post, as any app endpoint", async () => {
    const router = testRouter(recordedFetcher(HEALTHY).fetch);
    const response = await router.fetch(new Request(`${ORIGIN}/api/v1/bops`), env, createExecutionContext());
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
    expect(await response.json()).toMatchObject({ refusal: { code: "noSuchEndpoint" } });
  });
});
