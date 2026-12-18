import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import deezerSearchNoneJson from "./fixtures/deezer-search-none.json?raw";
import deezerTrack from "./fixtures/deezer-track.json";
import { HEALTHY, recordedFetcher } from "./helpers";
import { linesDrained } from "./lines";
import { musicBrainzCalls, musicBrainzSearches } from "./musicbrainz";
import { SPOTIFY_LINK, DEEZER_LINK } from "./song-links";
import { type Requester, setup, postForm, postAsScript, paste } from "./router-setup";

beforeEach(resetBops);

// The paste itself is tested through its interface in the looks-*.test.ts files. These cover the HTTP around it.
describe("POST /api/paste", () => {
  it("answers a new song's form post with a 303 to its bop page as the Maker, a cache MISS and the calls made before the answer", async () => {
    const { request } = setup();
    const response = await postForm(request, `${SPOTIFY_LINK}?si=abc`);
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toMatch(/^\/s\/[0-9A-Za-z]{8}\?made=1$/u);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Boppin-Cache")).toBe("MISS");
    expect(response.headers.get("X-Boppin-Upstream-Calls")).toBe("2");
  });

  it("answers the script's post with JSON saying where to go, and the same cache and upstream-call headers", async () => {
    const { request, settled } = setup();
    const response = await postAsScript(request, `${SPOTIFY_LINK}?si=abc`);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Boppin-Cache")).toBe("MISS");
    expect(response.headers.get("X-Boppin-Upstream-Calls")).toBe("2");
    const { to } = await response.json<{ to: string }>();
    await settled();
    const id = await paste(request, SPOTIFY_LINK);
    expect(to).toBe(`/s/${id}?made=1`);

    const again = await postAsScript(request, SPOTIFY_LINK);
    expect(again.headers.get("X-Boppin-Cache")).toBe("HIT");
    expect(again.headers.get("X-Boppin-Upstream-Calls")).toBe("0");
    expect(await again.json()).toEqual({ to: `/s/${id}?made=1` });
  });
});

describe("a paste of a song boppin has a bop of", () => {
  it("answers a repeated paste as a cache HIT with no upstream calls", async () => {
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    const again = await postForm(request, `${SPOTIFY_LINK}?si=another-share-token`);
    expect(again.headers.get("Location")).toBe(`/s/${id}?made=1`);
    expect(again.headers.get("X-Boppin-Cache")).toBe("HIT");
    expect(again.headers.get("X-Boppin-Upstream-Calls")).toBe("0");
  });

  it("joins the bop that holds a pasted Deezer track's ISRC under another track ID, with one upstream call and no look after the answer", async () => {
    const otherId = {
      ...deezerTrack,
      id: 999,
      link: "https://www.deezer.com/track/999",
    };
    const fake = recordedFetcher({ ...HEALTHY, "https://api.deezer.com/track/999": { body: JSON.stringify(otherId) } });
    const { request, settled } = setup(fake.fetch);
    const id = await paste(request, DEEZER_LINK);
    await settled();
    await linesDrained();
    const calls = fake.calls.length;
    const asked = musicBrainzCalls.length;

    const again = await postForm(request, "https://www.deezer.com/track/999");
    expect(again.headers.get("Location")).toBe(`/s/${id}?made=1`);
    expect(again.headers.get("X-Boppin-Cache")).toBe("MISS");
    expect(again.headers.get("X-Boppin-Upstream-Calls")).toBe("1");
    await settled();
    await linesDrained();
    expect(fake.calls.slice(calls)).toEqual(["https://api.deezer.com/track/999"]);
    expect(musicBrainzCalls).toHaveLength(asked);

    const repeated = await postForm(request, "https://www.deezer.com/track/999");
    expect(repeated.headers.get("Location")).toBe(`/s/${id}?made=1`);
    expect(repeated.headers.get("X-Boppin-Cache")).toBe("HIT");
  });
});

describe("a paste POST /api/paste refuses", () => {
  it.each<[string, string, number, string]>([
    [
      "a site boppin doesn't know",
      "https://example.com/x",
      422,
      "boppin doesn't know that site. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.",
    ],
    [
      "an empty box",
      "  ",
      400,
      "Nothing to convert yet. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link, or search for a song.",
    ],
    [
      "words",
      "never gonna give you up",
      400,
      "Song search needs JavaScript. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.",
    ],
  ])(
    "answers the script's post of %s with the message as JSON, with the failure's status",
    async (_name, pasted, status, message) => {
      const { request } = setup();
      const response = await postAsScript(request, pasted);
      expect(response.status).toBe(status);
      expect(response.headers.get("Content-Type")).toBe("application/json");
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await response.json()).toEqual({ error: message, canRetry: false });
    },
  );
});

describe("a paste POST /api/paste gets no song for", () => {
  it("answers the script's post with JSON when the source music app doesn't answer, saying trying again can help", async () => {
    const { request } = setup(() => Promise.resolve(new Response("down", { status: 500 })));
    const response = await postAsScript(request, SPOTIFY_LINK);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "A music service isn't answering right now. Try again in a minute.",
      canRetry: true,
    });
  });

  it("says boppin couldn't find a song neither Deezer's search nor MusicBrainz's finds, keeping the paste in the box", async () => {
    const { request } = setup(
      recordedFetcher({ ...HEALTHY, "https://api.deezer.com/search": { body: deezerSearchNoneJson } }).fetch,
    );
    const response = await postForm(request, SPOTIFY_LINK);
    expect(musicBrainzSearches).toHaveLength(1);
    expect(response.status).toBe(404);
    const page = await response.text();
    expect(page).toContain('<p class="error" id="error" role="alert">boppin couldn&#39;t find this song.</p>');
    expect(page).toContain(`value="${SPOTIFY_LINK}"`);
  });
});

function postUnknownSite(request: Requester, accept: string, language: string | null): Promise<Response> {
  const headers: Record<string, string> = { Accept: accept, "Content-Type": "application/x-www-form-urlencoded" };
  if (language !== null) headers["Accept-Language"] = language;
  return request("/api/paste", {
    method: "POST",
    headers,
    body: new URLSearchParams({ url: "https://example.com/x" }).toString(),
  });
}

describe("a Refusal in the reader's language", () => {
  const ENGLISH =
    "boppin doesn't know that site. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.";
  const GERMAN =
    "boppin kennt diese Website nicht. Füg einen Songlink von Spotify, Apple Music, Deezer, Audiomack, QQ Music oder Bandcamp ein.";
  const ASKED = [
    ["de", GERMAN],
    ["en", ENGLISH],
    ["fr", ENGLISH],
    [null, ENGLISH],
  ] as const;

  it.each(ASKED)("answers the script's post with Accept-Language %s in its language", async (language, message) => {
    const { request } = setup();
    const response = await postUnknownSite(request, "application/json", language);
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: message, canRetry: false });
  });

  it.each(ASKED)(
    "shows a form post's Refusal with Accept-Language %s under the box in its language",
    async (language, message) => {
      const { request } = setup();
      const response = await postUnknownSite(request, "text/html", language);
      expect(response.status).toBe(422);
      expect(await response.text()).toContain(
        `<p class="error" id="error" role="alert">${message.replaceAll("'", "&#39;")}</p>`,
      );
    },
  );
});

describe("a post that isn't the Paste box's", () => {
  it("no longer answers JSON: a JSON body is a bad request", async () => {
    const { request } = setup();
    const response = await request("/api/paste", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: SPOTIFY_LINK }),
    });
    expect(response.status).toBe(400);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
  });

  it("rejects an oversized body without a Content-Length", async () => {
    const { request } = setup();
    const big = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < 40; i++) controller.enqueue(new Uint8Array(1024).fill(97));
        controller.close();
      },
    });
    const response = await request("/api/paste", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: big,
      duplex: "half",
    } as RequestInit);
    expect(response.status).toBe(400);
  });

  it("rejects other bodies and other methods", async () => {
    const { request } = setup();
    expect(
      (await request("/api/paste", { method: "POST", headers: { "Content-Type": "text/plain" }, body: SPOTIFY_LINK }))
        .status,
    ).toBe(400);
    const get = await request("/api/paste");
    expect(get.status).toBe(405);
    expect(get.headers.get("Allow")).toBe("POST");
  });
});

describe("the old /api/resolve", () => {
  it("answers a paste posted to the old /api/resolve as any unknown path, and asks no music app", async () => {
    const fake = recordedFetcher(HEALTHY);
    const { request } = setup(fake.fetch);
    const post = (path: string) =>
      request(path, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ url: SPOTIFY_LINK }).toString(),
      });
    const [old, unknown] = [await post("/api/resolve"), await post("/api/nothing-here")];
    expect(old.status).toBe(unknown.status);
    expect(old.headers.get("Allow")).toBe(unknown.headers.get("Allow"));
    expect(await old.text()).toBe(await unknown.text());
    expect(fake.calls).toHaveLength(0);
  });
});
