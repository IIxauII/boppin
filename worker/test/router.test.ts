import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createRouter } from "../src/router";
import { CATALOG } from "@boppin/catalog";
import { SOURCE_MUSIC_APPS } from "../src/source-music-apps";
import type { LinksAnswer, LiveMessage } from "@boppin/bop";
import type { Fetcher } from "../src/types";
import { resetBops, seedBop, storedTables, testStart } from "./bops";
import deezerSearchNoneJson from "./fixtures/deezer-search-none.json?raw";
import deezerTrackJson from "./fixtures/deezer-track.json?raw";
import itunesSearchJson from "./fixtures/itunes-search.json?raw";
import musicBrainzJson from "./fixtures/musicbrainz-isrc.json?raw";
import { appleHeld, HEALTHY, recordedFetcher, testRouter } from "./helpers";
import { linesDrained } from "./lines";
import { expectSavedAnswer } from "./saved-answers";
import { musicBrainzCalls, musicBrainzHeld, musicBrainzSearches } from "./musicbrainz";

const ORIGIN = "https://boppin.test";
const SPOTIFY_LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
const DEEZER_LINK = "https://www.deezer.com/track/14408104";
const APPLE_LINK = "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421";

/** Not real keys: the tests that set them make no lookup, so nothing is asked with them. */
const EVERY_SOURCE_MUSIC_APP_ON = {
  TIDAL_CLIENT_ID: "test-id",
  TIDAL_CLIENT_SECRET: "test-secret",
  YOUTUBE_API_KEY: "test-key",
};

type Requester = (path: string, init?: RequestInit) => Promise<Response>;

/** `settled` waits for the work each request left running after its answer (`ctx.waitUntil`). */
function setup(
  fetcher: Fetcher = recordedFetcher(HEALTHY).fetch,
  options: Parameters<typeof testRouter>[1] = {},
): { request: Requester; settled: () => Promise<void> } {
  const router = testRouter(fetcher, options);
  const contexts: ExecutionContext[] = [];
  return {
    request: (path, init) => {
      const ctx = createExecutionContext();
      contexts.push(ctx);
      return router.fetch(new Request(`${ORIGIN}${path}`, init), env, ctx);
    },
    settled: async () => {
      await Promise.all(contexts.map((ctx) => waitOnExecutionContext(ctx)));
    },
  };
}

function asking(language: string | null, headers: Record<string, string> = {}): RequestInit {
  return { headers: language === null ? headers : { ...headers, "Accept-Language": language } };
}

function postForm(request: Requester, url: string): Promise<Response> {
  return request("/api/paste", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ url }).toString(),
  });
}

/** The paste box's post as its script sends it, asking for JSON. */
function postAsScript(request: Requester, url: string): Promise<Response> {
  return request("/api/paste", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ url }).toString(),
  });
}

/** The paste box's form post: its bop's share ID. */
async function paste(request: Requester, url: string): Promise<string> {
  const response = await postForm(request, url);
  expect(response.status).toBe(303);
  return /^\/s\/([0-9A-Za-z]{8})\?made=1$/.exec(response.headers.get("Location") ?? "")?.[1] ?? "";
}

/** Each music app button's music app, whether it is a search link, and its href, in page order. */
function buttons(page: string): Array<{ musicApp: string; search: boolean; href: string }> {
  return [...page.matchAll(/<a class="music-app music-app-([\w-]+)( is-search)?" href="([^"]+)"/g)].map((match) => ({
    musicApp: match[1] as string,
    search: match[2] !== undefined,
    href: match[3] as string,
  }));
}

function bodyData(page: string): Record<string, string> {
  const body = /<body ([^>]*)>/.exec(page)?.[1] ?? "";
  return Object.fromEntries([...body.matchAll(/data-([\w-]+)="([^"]*)"/g)].map((match) => [match[1], match[2]]));
}

/** A bop page's socket: every message it got, and whether it was closed. */
async function listen(request: Requester, id: string): Promise<{ messages: LiveMessage[]; closed: Promise<void> }> {
  const response = await request(`/s/${id}/live`, { headers: { Upgrade: "websocket" } });
  expect(response.status).toBe(101);
  const socket = response.webSocket!;
  const messages: LiveMessage[] = [];
  const closed = new Promise<void>((resolve) => socket.addEventListener("close", () => resolve()));
  socket.addEventListener("message", (event) => void messages.push(JSON.parse(event.data as string) as LiveMessage));
  socket.accept();
  return { messages, closed };
}

beforeEach(resetBops);

// The paste itself is tested through its interface in looks.test.ts. These cover the HTTP around it.
describe("POST /api/paste", () => {
  it("answers a new song's form post with a 303 to its bop page as the Maker, a cache MISS and the calls made before the answer", async () => {
    const { request } = setup();
    const response = await postForm(request, `${SPOTIFY_LINK}?si=abc`);
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toMatch(/^\/s\/[0-9A-Za-z]{8}\?made=1$/);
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
    const { to } = (await response.json()) as { to: string };
    await settled();
    const id = await paste(request, SPOTIFY_LINK);
    expect(to).toBe(`/s/${id}?made=1`);

    const again = await postAsScript(request, SPOTIFY_LINK);
    expect(again.headers.get("X-Boppin-Cache")).toBe("HIT");
    expect(again.headers.get("X-Boppin-Upstream-Calls")).toBe("0");
    expect(await again.json()).toEqual({ to: `/s/${id}?made=1` });
  });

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

    function post(request: Requester, accept: string, language: string | null): Promise<Response> {
      const headers: Record<string, string> = { Accept: accept, "Content-Type": "application/x-www-form-urlencoded" };
      if (language !== null) headers["Accept-Language"] = language;
      return request("/api/paste", {
        method: "POST",
        headers,
        body: new URLSearchParams({ url: "https://example.com/x" }).toString(),
      });
    }

    it.each(ASKED)("answers the script's post with Accept-Language %s in its language", async (language, message) => {
      const { request } = setup();
      const response = await post(request, "application/json", language);
      expect(response.status).toBe(422);
      expect(await response.json()).toEqual({ error: message, canRetry: false });
    });

    it.each(ASKED)(
      "shows a form post's Refusal with Accept-Language %s under the box in its language",
      async (language, message) => {
        const { request } = setup();
        const response = await post(request, "text/html", language);
        expect(response.status).toBe(422);
        expect(await response.text()).toContain(
          `<p class="error" id="error" role="alert">${message.replaceAll("'", "&#39;")}</p>`,
        );
      },
    );
  });

  it("answers the script's post with JSON when the source music app doesn't answer, saying trying again can help", async () => {
    const { request } = setup(async () => new Response("down", { status: 500 }));
    const response = await postAsScript(request, SPOTIFY_LINK);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "A music service isn't answering right now. Try again in a minute.",
      canRetry: true,
    });
  });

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
      ...(JSON.parse(deezerTrackJson) as Record<string, unknown>),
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

describe("landing page", () => {
  it("renders the paste box", async () => {
    const { request } = setup();
    const response = await request("/");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    const page = await response.text();
    expect(page).toContain('<form class="convert" method="post" action="/api/v1/paste"');
    expect(page).toContain('name="url"');
    expect(page).toContain('<button class="btn primary" type="submit"><span class="label">bop</span></button>');
    expect(page).not.toContain("One link for every music app");
    expect(page).not.toContain("No account, no tracking.");
    expect(page).not.toContain("data-paste");
    expect(page).not.toContain('class="result"');
  });

  it("invites a song link or a typed song, with a phone's normal keyboard and no autocorrect", async () => {
    const { request } = setup();
    const page = await (await request("/")).text();
    const box = /<input id="url"[^>]*>/.exec(page)?.[0] ?? "";
    expect(page).toContain('<label class="sr-only" for="url">Song link or name</label>');
    expect(box).toContain('placeholder="Paste a link or search"');
    expect(box).not.toContain("inputmode");
    expect(box).toContain('autocorrect="off"');
    expect(box).toContain('autocapitalize="off"');
    expect(box).toContain('spellcheck="false"');
  });

  it("describes the site as taking a song link from a switched-on source music app or a typed song, to search engines and link previews", async () => {
    const { request } = setup();
    const page = await (await request("/")).text();
    expect(page).toContain(
      '<meta name="description" content="Paste a song link from Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp, or search for a song, and get one short link that opens in every music app.">',
    );
    expect(page).toContain(
      '<meta property="og:description" content="Paste a song link or search for a song, get one short link that opens in every music app.">',
    );
  });

  it("names every source music app, in the entries table's order, while every one is switched on", async () => {
    const { request } = setup(undefined, { secrets: EVERY_SOURCE_MUSIC_APP_ON });
    expect(await (await request("/")).text()).toContain(
      '<meta name="description" content="Paste a song link from Spotify, Apple Music, Deezer, Tidal, Audiomack, QQ Music, Bandcamp or YouTube Music, or search for a song, and get one short link that opens in every music app.">',
    );
    expect(await (await postForm(request, "  ")).text()).toContain(
      '<p class="error" id="error" role="alert">Nothing to convert yet. Paste a Spotify, Apple Music, Deezer, Tidal, Audiomack, QQ Music, Bandcamp or YouTube Music song link, or search for a song.</p>',
    );
  });

  it("takes a form post to the bop page, where Copy is filled for the Maker", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    const page = await (await request(`/s/${id}?made=1`)).text();
    expect(page).toContain("Never Gonna Give You Up");
    expect(page).toContain(`<button class="round filled" type="button" data-copy="${ORIGIN}/s/${id}"`);
    expect(bodyData(page).address).toBe(`/s/${id}`);
    const receiver = await (await request(`/s/${id}`)).text();
    expect(receiver).toContain(`<button class="round" type="button" data-copy="${ORIGIN}/s/${id}"`);
    expect(receiver).not.toContain("round filled");
    expect(bodyData(receiver).address).toBeUndefined();
  });

  it("shows a clear message for bad input on a form post, keeping what was typed", async () => {
    const { request } = setup();
    const response = await request("/api/paste", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url: 'https://example.com/"><script>alert(1)</script>' }).toString(),
    });
    expect(response.status).toBe(422);
    const page = await response.text();
    expect(page).toContain('role="alert"');
    expect(page).toContain("boppin doesn&#39;t know that site.");
    expect(page).not.toContain("<script>alert(1)</script>");
    expect(page).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("refuses a paste from a switched-off source music app, naming the switched-on ones to paste from instead", async () => {
    const { request } = setup();
    const response = await postForm(request, "https://tidal.com/browse/track/1781883");
    expect(response.status).toBe(422);
    expect(await response.text()).toContain(
      '<p class="error" id="error" role="alert">Tidal links can&#39;t be converted yet. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.</p>',
    );
  });

  it("says an before a first switched-on source music app whose name starts with a vowel", async () => {
    const sourceMusicApps = SOURCE_MUSIC_APPS.map((musicApp) =>
      musicApp.id === "spotify" ? { ...musicApp, secrets: ["TEST_SPOTIFY_KEY"] } : musicApp,
    );
    const { request } = setup(undefined, { sourceMusicApps });
    expect(await (await postForm(request, SPOTIFY_LINK)).text()).toContain(
      '<p class="error" id="error" role="alert">Spotify links can&#39;t be converted yet. Paste an Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.</p>',
    );
  });

  it("offers typing a song as well as pasting a link from a switched-on source music app when the box is empty", async () => {
    const { request } = setup();
    const response = await postForm(request, "  ");
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(
      '<p class="error" id="error" role="alert">Nothing to convert yet. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link, or search for a song.</p>',
    );
  });

  it("redirects an old landing address for good to its bop page, which then doesn't Auto-open", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    const old = await request(`/?r=${id}`, { headers: { Cookie: "saved-music-app=deezer" } });
    expect(old.status).toBe(301);
    expect(old.headers.get("Location")).toBe(`/s/${id}?show=1`);
    // Deezer has a real link for this bop, so without `?show=` the bop page Auto-opens it.
    expect((await request(`/s/${id}`, { headers: { Cookie: "saved-music-app=deezer" } })).status).toBe(302);
    const opened = await request(`/s/${id}?show=1`, { headers: { Cookie: "saved-music-app=deezer" } });
    expect(opened.status).toBe(200);
  });

  it("redirects an old landing address with a made-up ID to the bop page's \"This link doesn't exist\"", async () => {
    const { request } = setup();
    const old = await request("/?r=AAAAAAAA");
    expect(old.status).toBe(301);
    expect(old.headers.get("Location")).toBe("/s/AAAAAAAA?show=1");
    const gone = await request("/s/AAAAAAAA?show=1");
    expect(gone.status).toBe(404);
    expect(await gone.text()).toContain("This link doesn&#39;t exist");
  });

  it.each(["/?r=", "/?r=nope", "/?r=%2F%2Fevil.example"])(
    "shows the paste box for %s, which holds no share ID",
    async (path) => {
      const { request } = setup();
      const response = await request(path);
      expect(response.status).toBe(200);
      const page = await response.text();
      expect(page).toContain('<form class="convert"');
      expect(page).not.toContain('role="alert"');
    },
  );

  it("makes the bop of a pasted old landing address", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    expect(await paste(request, `https://boppin.de/?r=${id}`)).toBe(id);
  });

  it("shows a failed form paste without the stopped notice, even when the address asks for one", async () => {
    const { request } = setup();
    const response = await request("/api/paste?stopped=tidal", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url: "https://example.com/x" }).toString(),
    });
    expect(response.status).toBe(422);
    const page = await response.text();
    expect(page).toContain('role="alert"');
    expect(page).not.toContain('class="notice"');
  });

  it("puts back only the first 2048 characters of a long failed paste", async () => {
    const { request } = setup();
    const response = await request("/api/paste", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url: "a".repeat(3000) }).toString(),
    });
    expect(response.status).toBe(400);
    const page = await response.text();
    expect(page).toContain(`value="${"a".repeat(2048)}"`);
  });

  it("lands a Maker with a Saved music app on the bop page, not in the music app", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    // Deezer has a real link for this bop, so without the marker the bop page Auto-opens it.
    expect((await request(`/s/${id}`, { headers: { Cookie: "saved-music-app=deezer" } })).status).toBe(302);
    const landed = await request(`/s/${id}?made=1`, { headers: { Cookie: "saved-music-app=deezer" } });
    expect(landed.status).toBe(200);
    expect(bodyData(await landed.text())["auto-open"] ?? "").toBe("");
  });
});

describe("GET /s/<id>", () => {
  /** A pasted song, with the look after the paste done. */
  async function seeded(): Promise<{ id: string; request: Requester }> {
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    return { id, request };
  }

  it("shows cover, title, artist and a button for every music app", async () => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    const page = await response.text();

    expect(page).toContain('<h1 class="title">Never Gonna Give You Up</h1>');
    expect(page).toContain('<p class="artist">Rick Astley</p>');
    expect(page).toContain('src="https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673"');
    const shown = buttons(page);
    expect(shown.map((button) => button.musicApp)).toEqual([
      "spotify",
      "youtube",
      "apple",
      "amazon",
      "deezer",
      "tidal",
      "soundcloud",
      "qobuz",
      "audiomack",
      "bandcamp",
      "qqmusic",
    ]);
    expect(shown.map((button) => button.search)).toEqual([
      false,
      true,
      false,
      true,
      false,
      true,
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(shown[4]?.href).toBe(DEEZER_LINK);
    expect(page).not.toContain("/change?id=");
    expect(page).toContain(`data-copy="${ORIGIN}/s/${id}"`);
  });

  it("leaves the YouTube API Services notice to Privacy policy and terms, which it links", async () => {
    const { id, request } = await seeded();
    const page = await (await request(`/s/${id}`)).text();
    expect(page).not.toContain("YouTube API Services");
    expect(page).toContain('<a href="/privacy">Privacy policy and terms</a>');
  });

  it("lists every music app once, in the default order, search links among the real ones, with no group label", async () => {
    const { request } = setup();
    const bop = await seedBop(
      {
        title: "Never Gonna Give You Up",
        artist: "Rick Astley",
        album: null,
        durationMs: 213_573,
        artworkUrl: null,
        isrc: "GBARL0600786",
      },
      { musicApp: "deezer", trackId: "14408104", url: DEEZER_LINK, match: "source" },
    );
    const page = await (await request(`/s/${bop.recording.id}`)).text();
    expect(buttons(page).map((button) => [button.musicApp, button.search])).toEqual([
      ["spotify", true],
      ["youtube", true],
      ["apple", true],
      ["amazon", true],
      ["deezer", false],
      ["tidal", true],
      ["soundcloud", true],
      ["qobuz", true],
      ["audiomack", true],
      ["bandcamp", true],
      ["qqmusic", true],
    ]);
    expect(page).not.toContain("group-label");
    expect(page).not.toContain("No exact match");
  });

  it("makes every button alike but for its end mark, and names it Open in <music app> or <music app> search", async () => {
    const { id, request } = await seeded();
    const page = await (await request(`/s/${id}`)).text();
    expect(page).toContain('<span class="name"><span class="sr-only">Open in </span>Apple Music</span>');
    expect(page).toContain('<span class="name">YouTube Music<span class="sr-only"> search</span></span>');
    const ends = [
      ...page.matchAll(/<a class="music-app [^>]*>.*?<\/span>(<span class="end" aria-hidden="true">.*?<\/span>)<\/a>/g),
    ].map((match) => match[1]);
    expect(ends).toHaveLength(11);
    expect(new Set(ends).size).toBe(1);
    expect(ends[0]).toMatch(/<svg class="go" .*<svg class="find" /);
    expect(page).not.toContain('class="tag"');
  });

  it("says the same in every link preview, whatever the real links are", async () => {
    const { id, request } = await seeded();
    const page = await (await request(`/s/${id}`)).text();
    expect(page).toContain('<meta property="og:description" content="Listen on the music app you use.">');
    expect(page).toContain('<meta name="description" content="Listen on the music app you use.">');
  });

  it("copies the short link from a click on the sleeve, and has Copy and Share beside the song for the page's script to show", async () => {
    const { id, request } = await seeded();
    const page = await (await request(`/s/${id}`)).text();
    expect(page).toContain(`<div class="cover" data-spin data-copy="${ORIGIN}/s/${id}"`);
    expect(page).toContain('<span class="copied" role="status" data-flash></span>');
    const meta = page.slice(page.indexOf('<div class="meta">'), page.indexOf('<nav class="music-apps"'));
    const pair = meta.slice(meta.indexOf('<div class="pass-on" hidden>'));
    expect(pair).toContain(
      `<button class="round" type="button" data-copy="${ORIGIN}/s/${id}" data-copy-failed="Couldn&#39;t copy" data-copied="Copied" data-flash-in="copy-said" aria-label="Copy link" title="Copy link">`,
    );
    expect(pair).toContain('<span class="said" id="copy-said" role="status"></span>');
    expect(pair).toContain(
      `<button class="round" type="button" data-share="${ORIGIN}/s/${id}" data-title="Never Gonna Give You Up – Rick Astley" aria-label="Share" title="Share" hidden>`,
    );
    expect(page.slice(page.indexOf('<nav class="music-apps"'), page.indexOf("</main>"))).not.toContain("<button");
  });

  it("starts every music app button with that music app's mark, hidden from screen readers and styled without inline style", async () => {
    const { id, request } = await seeded();
    const page = await (await request(`/s/${id}`)).text();
    const buttons = [...page.matchAll(/<a class="music-app music-app-([\w-]+)[^>]*>(.*?)<\/a>/g)];
    expect(buttons).toHaveLength(11);
    for (const [, musicApp, inside] of buttons) {
      expect(inside, musicApp).toMatch(
        /^<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="[^"]+" aria-hidden="true" focusable="false">.+?<\/svg><span class="name">/,
      );
    }
    expect(page).not.toContain(" style=");
  });

  it("lets the page load cover art from every host the catalog accepts cover art from", async () => {
    const { id, request } = await seeded();
    const policy = (await request(`/s/${id}`)).headers.get("Content-Security-Policy") ?? "";
    const imgSrc =
      policy
        .split("; ")
        .find((directive) => directive.startsWith("img-src "))
        ?.split(" ")
        .slice(1) ?? [];
    const artworkHosts = CATALOG.flatMap((musicApp) => musicApp.artworkHosts ?? []);
    expect(artworkHosts).toContain("*.scdn.co");
    expect(imgSrc).toEqual(
      expect.arrayContaining(["'self'", "data:", ...artworkHosts.map((host) => `https://${host}`)]),
    );
  });

  it("offers saving a music app only through the bar, whose Yes link each music app button carries", async () => {
    const { id, request } = await seeded();
    const page = await (await request(`/s/${id}`)).text();
    expect(page).not.toContain(`href="/s/${id}?music-app=`);
    expect(page).toMatch(
      new RegExp(
        `<a class="music-app music-app-deezer" [^>]*data-music-app="deezer" data-name="Deezer" data-save="/s/${id}\\?music-app=deezer">`,
      ),
    );
    expect(page).toContain(
      "<p>Go straight to <span data-save-offer-name></span> next time? boppin links will skip this page.</p>",
    );
    expect(page).toMatch(/<a class="btn yes" data-save-offer-yes [^>]*>Yes, skip it<\/a>/);
    expect(page).toMatch(/<button class="btn no" [^>]*data-save-offer-no>Not now<\/button>/);
  });

  it("saving a music app through the bar keeps it a year, confirms it with Undo, and Undo says it stopped", async () => {
    const { id, request } = await seeded();
    const page = await (await request(`/s/${id}`)).text();
    const save = new RegExp(`data-music-app="deezer" [^>]*data-save="([^"]+)"`).exec(page)?.[1];
    expect(save).toBeDefined();

    const saving = await request(save!);
    expect(saving.status).toBe(302);
    expect(saving.headers.get("Location")).toBe(`/s/${id}?show=1&saved=deezer`);
    expect(saving.headers.get("Set-Cookie")).toBe(
      "saved-music-app=deezer; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax",
    );

    const confirmed = await (
      await request(saving.headers.get("Location")!, { headers: { Cookie: "saved-music-app=deezer" } })
    ).text();
    const undo = `<a href="/change?id=${id}" rel="nofollow">Undo</a>`;
    expect(confirmed).toContain(`Done. In this browser, boppin links now go straight to Deezer. ${undo}`);
    expect(confirmed).not.toContain("Links open in Deezer for you");

    const undone = await request(`/change?id=${id}`, { headers: { Cookie: "saved-music-app=deezer" } });
    expect(undone.headers.get("Set-Cookie")).toBe(
      "saved-music-app=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax",
    );
    const back = await (await request(undone.headers.get("Location")!)).text();
    expect(back).toContain("Links won&#39;t open in Deezer automatically any more.");
    expect(back).toContain(`<h1 class="title">Never Gonna Give You Up</h1>`);
  });

  it("auto-opens the Saved music app's track link, among other cookies", async () => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`, { headers: { Cookie: "theme=dark; saved-music-app=apple; other=1" } });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(APPLE_LINK);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("shows the page with no notice when the Saved music app only has a search link, and offers to stop auto-opening", async () => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`, { headers: { Cookie: "saved-music-app=tidal" } });
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).not.toContain('class="notice"');
    expect(page).not.toContain("no exact match");
    expect(page).toContain(`<a href="/change?id=${id}" rel="nofollow">Stop auto-opening Tidal</a>`);
  });

  it("ignores an svc cookie from before the rename: the bop page, no Auto-open", async () => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`, { headers: { Cookie: "svc=deezer" } });
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain(`<h1 class="title">Never Gonna Give You Up</h1>`);
    expect(page).not.toContain("Links open in");
    expect(page).not.toContain("/change?id=");
  });

  it.each([
    // iMessage's link preview fetcher
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0",
    "WhatsApp/2.23.20.0 A",
  ])("gives the preview bot %j the page with Open Graph tags, even with a music app saved", async (userAgent) => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`, {
      headers: { "User-Agent": userAgent, Cookie: "saved-music-app=deezer" },
    });
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain('<meta property="og:title" content="Never Gonna Give You Up – Rick Astley">');
    expect(page).toContain(
      '<meta property="og:image" content="https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673">',
    );
    expect(page).toContain(`<meta property="og:url" content="${ORIGIN}/s/${id}">`);
  });

  it("answers HEAD like GET", async () => {
    const { id, request } = await seeded();
    expect((await request(`/s/${id}`, { method: "HEAD" })).status).toBe(200);
    expect((await request(`/s/${id}`, { method: "HEAD", headers: { Cookie: "saved-music-app=deezer" } })).status).toBe(
      302,
    );
  });

  it("returns a friendly 404 for unknown and malformed ids", async () => {
    const { request } = setup();
    for (const path of ["/s/AAAAAAAA", "/s/nope", "/s/%3Cscript%3E", "/nothing-here"]) {
      const response = await request(path);
      expect(response.status).toBe(404);
      expect(await response.text()).toContain("Convert a song link");
    }
  });

  it("shows the not-found page for an ID whose object holds no bop, and stores nothing for it", async () => {
    const { request } = setup();
    const response = await request("/s/Zz9Yy8Xx");
    expect(response.status).toBe(404);
    expect(await response.text()).toContain("This link doesn&#39;t exist");
    expect(await storedTables("Zz9Yy8Xx")).toEqual([]);
  });

  it("escapes everything that came from a music app, and falls back to the default preview image", async () => {
    const { request } = setup();
    const bop = await seedBop(
      {
        title: '<img src=x onerror=alert(1)> "Quoted"',
        artist: "Tom & Jerry <b>",
        album: null,
        durationMs: null,
        artworkUrl: null,
        isrc: null,
      },
      { musicApp: "deezer", trackId: "1", url: "https://www.deezer.com/track/1?a=1&b=2", match: "source" },
    );
    const page = await (await request(`/s/${bop.recording.id}`)).text();
    expect(page).not.toContain("<img src=x");
    expect(page).toContain("&lt;img src=x onerror=alert(1)&gt; &quot;Quoted&quot;");
    expect(page).toContain("Tom &amp; Jerry &lt;b&gt;");
    expect(page).toContain('href="https://www.deezer.com/track/1?a=1&amp;b=2"');
    expect(page).toContain(`<meta property="og:image" content="${ORIGIN}/og.png">`);
  });
});

describe("a bop page while a look runs", () => {
  it("listens while the paste's look runs, which stores Apple's link after the paste's answer", async () => {
    const apple = appleHeld();
    const { request, settled } = setup(apple.fetch);
    const id = await paste(request, SPOTIFY_LINK);

    const during = await (await request(`/s/${id}`)).text();
    expect(bodyData(during)).toEqual({
      "saved-music-app": "",
      live: `/api/v1/bop-pages/${id}/live`,
      links: `/api/v1/bop-pages/${id}/links`,
      "auto-open": "",
      "open-in-before": "Open in ",
      "open-in-after": "",
    });
    expect(buttons(during).find((button) => button.musicApp === "apple")?.search).toBe(true);

    apple.release();
    await settled();
    await linesDrained();
    const after = await (await request(`/s/${id}`)).text();
    expect(bodyData(after)).toEqual({ "saved-music-app": "" });
    expect(buttons(after).find((button) => button.musicApp === "apple")).toEqual({
      musicApp: "apple",
      search: false,
      href: APPLE_LINK.replace(/&/g, "&amp;"),
    });
  });

  it("shows Qobuz and Audiomack as real links when MusicBrainz has them for the bop's ISRC", async () => {
    const relation = (resource: string) => ({ type: "free streaming", "target-type": "url", url: { resource } });
    const recording = {
      length: 213_573,
      relations: [
        relation("https://open.qobuz.com/track/200804904"),
        relation("https://audiomack.com/rickastley/song/never-gonna-give-you-up"),
      ],
    };
    const musicBrainz = musicBrainzHeld({
      GBARL0600786: { body: JSON.stringify({ isrc: "GBARL0600786", recordings: [recording] }) },
    });
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    musicBrainz.release();
    await linesDrained();

    const shown = buttons(await (await request(`/s/${id}`)).text());
    expect(shown.filter((button) => button.musicApp === "qobuz" || button.musicApp === "audiomack")).toMatchObject([
      { musicApp: "qobuz", search: false, href: "https://open.qobuz.com/track/200804904" },
      { musicApp: "audiomack", search: false, href: "https://audiomack.com/rickastley/song/never-gonna-give-you-up" },
    ]);
  });

  it("swaps in the real links MusicBrainz knows by ISRC on a bop page shown before they were found", async () => {
    const musicBrainz = musicBrainzHeld({ GBARL0600786: { body: musicBrainzJson } });
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();

    const shown = await (await request(`/s/${id}`)).text();
    expect(bodyData(shown)).toMatchObject({ live: `/api/v1/bop-pages/${id}/live` });
    expect(
      buttons(shown)
        .filter((button) => button.search)
        .map((button) => button.musicApp),
    ).toEqual(["youtube", "amazon", "tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"]);
    const live = await listen(request, id);

    musicBrainz.release();
    await linesDrained();
    await live.closed;
    expect(live.messages).toEqual<LiveMessage[]>([
      { type: "snapshot", links: expect.any(Array) },
      {
        type: "link",
        links: [
          { musicApp: "youtube", url: "https://music.youtube.com/watch?v=Om61naQC8is" },
          { musicApp: "tidal", url: "https://tidal.com/track/490851477" },
        ],
      },
      { type: "done" },
    ]);
    const after = await (await request(`/s/${id}`)).text();
    expect(bodyData(after)).toEqual({ "saved-music-app": "" });
    expect(
      buttons(after)
        .filter((button) => button.search)
        .map((button) => button.musicApp),
    ).toEqual(["amazon", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"]);
  });

  it("waits on the page for the Saved music app's real link, and Auto-opens by redirect once it is stored", async () => {
    const apple = appleHeld();
    const { request, settled } = setup(apple.fetch);
    const id = await paste(request, SPOTIFY_LINK);

    const waiting = await request(`/s/${id}`, { headers: { Cookie: "saved-music-app=apple" } });
    expect(waiting.status).toBe(200);
    const page = await waiting.text();
    expect(bodyData(page)).toMatchObject({ "saved-music-app": "apple", "auto-open": "apple" });
    expect(page).not.toContain('class="notice"');

    apple.release();
    await settled();
    const later = await request(`/s/${id}`, { headers: { Cookie: "saved-music-app=apple" } });
    expect(later.status).toBe(302);
    expect(later.headers.get("Location")).toBe(APPLE_LINK);
  });

  it("starts a re-check when a person opens a due bop, and not when a Preview bot does", async () => {
    let clock = testStart();
    let itunes = JSON.stringify({ resultCount: 0, results: [] });
    const fake = recordedFetcher({ ...HEALTHY, "https://itunes.apple.com/search": () => ({ body: itunes }) });
    const { request, settled } = setup(fake.fetch, { now: () => clock });
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    itunes = itunesSearchJson;
    clock += 25 * 60 * 60 * 1000;
    const calls = fake.calls.length;

    const byBot = await (await request(`/s/${id}`, { headers: { "User-Agent": "WhatsApp/2.23.20.0 A" } })).text();
    expect(bodyData(byBot)).toEqual({ "saved-music-app": "" });
    await settled();
    expect(fake.calls).toHaveLength(calls);

    const byPerson = await (await request(`/s/${id}`)).text();
    expect(bodyData(byPerson)).toMatchObject({ live: `/api/v1/bop-pages/${id}/live` });
    await settled();
    expect(fake.calls.slice(calls)).toEqual([expect.stringContaining("https://itunes.apple.com/search")]);
    expect(
      buttons(await (await request(`/s/${id}`)).text()).find((button) => button.musicApp === "apple")?.search,
    ).toBe(false);
  });

  it("gives the bop's real links as JSON at /s/<id>/links", async () => {
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    const response = await request(`/s/${id}/links`);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const { links } = await response.json<LinksAnswer>();
    expect(links.map((link) => link.musicApp).sort()).toEqual(["apple", "deezer", "spotify"]);
    expect((await request("/s/AAAAAAAA/links")).status).toBe(404);
  });

  it("opens the bop page's socket to the bop's object at /s/<id>/live, for a bop that exists", async () => {
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    const upgrade = { headers: { Upgrade: "websocket" } };
    const response = await request(`/s/${id}/live`, upgrade);
    expect(response.status).toBe(101);
    response.webSocket?.accept();
    response.webSocket?.close();
    expect((await request("/s/AAAAAAAA/live", upgrade)).status).toBe(404);
    expect((await request("/s/nope/live", upgrade)).status).toBe(404);
    expect(await storedTables("AAAAAAAA")).toEqual([]);
  });
});

// The pages call these; the unversioned addresses tested above keep answering for pages loaded before a deploy.
describe("the browser's endpoints at their versioned addresses", () => {
  const FORM = { "Content-Type": "application/x-www-form-urlencoded" };

  it("POST /api/v1/paste answers a form post with a 303 to the bop page, and the script's post with JSON saying where to go", async () => {
    const { request, settled } = setup();
    const body = new URLSearchParams({ url: SPOTIFY_LINK }).toString();

    const form = await request("/api/v1/paste", { method: "POST", headers: FORM, body });
    expect(form.status).toBe(303);
    expect(form.headers.get("Location")).toMatch(/^\/s\/[0-9A-Za-z]{8}\?made=1$/);
    expect(form.headers.get("Cache-Control")).toBe("private, no-store");

    const script = await request("/api/v1/paste", {
      method: "POST",
      headers: { ...FORM, Accept: "application/json" },
      body,
    });
    expect(script.status).toBe(200);
    expect(await script.json()).toEqual({ to: form.headers.get("Location") });
    expect(script.headers.get("X-Boppin-Cache")).toBe("HIT");
    await settled();
  });

  // The page's script draws Try again under the message only where trying again can help.
  it("POST /api/v1/paste answers a refused paste with its message and whether trying again can help, and other methods with 405", async () => {
    const { request } = setup();
    const refused = await request("/api/v1/paste", {
      method: "POST",
      headers: { ...FORM, Accept: "application/json" },
      body: new URLSearchParams({ url: "https://example.com/song" }).toString(),
    });
    await expectSavedAnswer("../libs/paste/answers/saved/v1/paste/unknown-site.json", {
      request: "POST /api/v1/paste",
      response: refused,
    });

    const got = await request("/api/v1/paste");
    expect(got.status).toBe(405);
    expect(got.headers.get("Allow")).toBe("POST");
  });

  it("POST /api/v1/paste answers a paste whose music app doesn't answer with its message, and that trying again can help", async () => {
    const { request } = setup(async () => new Response("down", { status: 500 }));
    const response = await request("/api/v1/paste", {
      method: "POST",
      headers: { ...FORM, Accept: "application/json" },
      body: new URLSearchParams({ url: SPOTIFY_LINK }).toString(),
    });
    await expectSavedAnswer("../libs/paste/answers/saved/v1/paste/music-app-not-answering.json", {
      request: "POST /api/v1/paste",
      response,
    });
  });

  it("POST /api/v1/suggestion-rows marks a link as a paste, asking no music app, and other methods get 405", async () => {
    const fake = recordedFetcher({});
    const { request } = setup(fake.fetch);
    const response = await request("/api/v1/suggestion-rows", {
      method: "POST",
      headers: FORM,
      body: new URLSearchParams({ q: SPOTIFY_LINK }).toString(),
    });
    expect(response.status).toBe(200);
    expect(response.headers.has("X-Boppin-Paste")).toBe(true);
    expect(await response.text()).toBe("");
    expect(fake.calls).toEqual([]);

    expect((await request("/api/v1/suggestion-rows")).status).toBe(405);
  });

  it("GET /api/v1/bop-pages/<id>/links gives the bop's real links as JSON, and a missing bop none with 404", async () => {
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    const response = await request(`/api/v1/bop-pages/${id}/links`);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const { links } = await response.json<LinksAnswer>();
    expect(links.map((link) => link.musicApp).sort()).toEqual(["apple", "deezer", "spotify"]);

    const missing = await request("/api/v1/bop-pages/AAAAAAAA/links");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ links: [] });
  });

  it("GET /api/v1/bop-pages/<id>/live opens the bop page's socket for a bop that exists, and 404s any other ID", async () => {
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    const upgrade = { headers: { Upgrade: "websocket" } };
    const response = await request(`/api/v1/bop-pages/${id}/live`, upgrade);
    expect(response.status).toBe(101);
    response.webSocket?.accept();
    response.webSocket?.close();
    expect((await request("/api/v1/bop-pages/AAAAAAAA/live", upgrade)).status).toBe(404);
    expect((await request("/api/v1/bop-pages/nope/live", upgrade)).status).toBe(404);
    expect(await storedTables("AAAAAAAA")).toEqual([]);
  });

  it("the bop page listens at the addresses its data names, and gets the paste's look's links there", async () => {
    const apple = appleHeld();
    const { request, settled } = setup(apple.fetch);
    const id = await paste(request, SPOTIFY_LINK);
    const data = bodyData(await (await request(`/s/${id}`)).text());

    const live = await request(data.live ?? "", { headers: { Upgrade: "websocket" } });
    expect(live.status).toBe(101);
    live.webSocket?.accept();
    live.webSocket?.close();

    apple.release();
    await settled();
    await linesDrained();
    const { links } = await (await request(data.links ?? "")).json<LinksAnswer>();
    expect(links.map((link) => link.musicApp)).toContain("apple");
  });
});

describe("www", () => {
  it("redirects every www address to the bare domain, keeping path and query", async () => {
    const router = testRouter(recordedFetcher({}).fetch);
    const visit = (url: string, init?: RequestInit) =>
      router.fetch(new Request(url, init), env, createExecutionContext());

    const page = await visit("https://www.boppin.test/s/Ab3dE9xZ?show=1");
    expect(page.status).toBe(308);
    expect(page.headers.get("Location")).toBe("https://boppin.test/s/Ab3dE9xZ?show=1");
    expect((await visit("https://www.boppin.test/")).headers.get("Location")).toBe("https://boppin.test/");

    const post = await visit("https://www.boppin.test/api/paste", {
      method: "POST",
      body: "url=x",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    expect(post.status).toBe(308);
    expect(post.headers.get("Location")).toBe("https://boppin.test/api/paste");
  });
});

describe("GET /change", () => {
  it("clears the cookie and returns to the bop page, naming the music app it stopped", async () => {
    const { request } = setup();
    const response = await request("/change?id=Ab3dE9xZ", { headers: { Cookie: "saved-music-app=deezer" } });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/s/Ab3dE9xZ?stopped=deezer");
    expect(response.headers.get("Set-Cookie")).toBe(
      "saved-music-app=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax",
    );
  });

  it("says which music app stopped auto-opening on the bop page, and nothing on the landing page", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    const message = "Links won&#39;t open in Tidal automatically any more.";
    expect(await (await request(`/s/${id}?stopped=tidal`)).text()).toContain(message);
    expect(await (await request("/?stopped=tidal")).text()).not.toContain(message);
  });
});

/** The Settings page's "Open links in" list: each entry's name, its link, and whether it is ticked. */
function openLinksIn(page: string): Array<{ name: string; href: string; ticked: boolean }> {
  const list = /<details class="open-links">([\s\S]*?)<\/details>/.exec(page)?.[1] ?? "";
  return [
    ...list.matchAll(
      /<a class="row[^"]*" href="([^"]+)" rel="nofollow"( aria-current="true")?>[\s\S]*?<span class="name">([^<]+)<\/span>([\s\S]*?)<\/a>/g,
    ),
  ].map((match) => ({
    name: match[3] as string,
    href: match[1] as string,
    ticked: match[2] !== undefined && (match[4] as string).includes('class="tick"'),
  }));
}

/** What the folded "Open links in" row names at its right. */
function openLinksInSays(page: string): string | undefined {
  return /<summary class="row"><span class="name">[^<]+<\/span><span class="value">([^<]+)<\/span>/.exec(page)?.[1];
}

describe("GET /settings", () => {
  it("shows Settings without a record or a script, kept out of search results", async () => {
    const { request } = setup();
    const response = await request("/settings");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const page = await response.text();
    expect(page).toContain("<title>Settings · boppin</title>");
    expect(page).toContain('<h1 class="sr-only">Settings</h1>');
    expect(page).toContain('<meta name="robots" content="noindex">');
    expect(page).not.toContain('class="deck"');
    expect(page).not.toContain("<script");
    expect(page).not.toContain("<footer");
    expect((await request("/settings", { method: "HEAD" })).status).toBe(200);
  });

  it("has three rows: Open links in, Privacy and terms, and Source code, which leaves for GitHub", async () => {
    const { request } = setup();
    const page = await (await request("/settings")).text();
    const rows = [
      ...page.matchAll(/<(?:summary|a) class="row"(?: href="([^"]+)")?><span class="name">([^<]+)<\/span>/g),
    ].map((match) => [match[2], match[1] ?? null]);
    expect(rows).toEqual([
      ["Open links in", null],
      ["Privacy and terms", "/privacy"],
      ["Source code", "https://github.com/IIxauII/boppin"],
    ]);
    expect(page).toMatch(
      /<a class="row" href="https:\/\/github\.com\/IIxauII\/boppin"><span class="name">Source code<\/span><svg class="end leaves"/,
    );
  });

  it("leads back to the landing page with a ‹ named Back, also when opened by its address", async () => {
    const { request } = setup();
    const page = await (await request("/settings")).text();
    expect(page).toContain('<a class="back round" href="/" aria-label="Back" title="Back">');
  });

  it("without a Saved music app, names Ask each time and ticks it, then lists every music app in the Worker's order", async () => {
    const { request } = setup();
    const page = await (await request("/settings")).text();
    expect(openLinksInSays(page)).toBe("Ask each time");
    expect(openLinksIn(page)).toEqual([
      { name: "Ask each time", href: "/change", ticked: true },
      ...[
        "Spotify",
        "YouTube Music",
        "Apple Music",
        "Amazon Music",
        "Deezer",
        "Tidal",
        "SoundCloud",
        "Qobuz",
        "Audiomack",
        "Bandcamp",
        "QQ Music",
      ].map((name) => ({
        name,
        href: `/change?music-app=${CATALOG.find((musicApp) => musicApp.name === name)?.id}`,
        ticked: false,
      })),
    ]);
  });

  it("with a Saved music app, names it on the first row and ticks it where it falls in the list", async () => {
    const { request } = setup();
    const page = await (await request("/settings", { headers: { Cookie: "saved-music-app=deezer" } })).text();
    expect(openLinksInSays(page)).toBe("Deezer");
    expect(
      openLinksIn(page)
        .filter((entry) => entry.ticked)
        .map((entry) => entry.name),
    ).toEqual(["Deezer"]);
    expect(
      openLinksIn(page)
        .map((entry) => entry.name)
        .indexOf("Deezer"),
    ).toBe(5);
  });

  it("gives each music app its mark, and Ask each time none", async () => {
    const { request } = setup();
    const page = await (await request("/settings")).text();
    const list = /<details class="open-links">([\s\S]*?)<\/details>/.exec(page)?.[1] ?? "";
    expect(list).toContain(
      '<a class="row" href="/change" rel="nofollow" aria-current="true"><span class="name">Ask each time</span>',
    );
    expect(list).toContain(
      '<a class="row music-app-spotify" href="/change?music-app=spotify" rel="nofollow"><svg class="ic"',
    );
  });

  it("orders the music apps for the reader's country", async () => {
    const { request } = setup();
    const page = await (await request("/settings", { cf: { country: "CN" } } as RequestInit)).text();
    expect(
      openLinksIn(page)
        .map((entry) => entry.name)
        .slice(0, 3),
    ).toEqual(["Ask each time", "QQ Music", "Apple Music"]);
  });

  it("is a folded list in a <details>, which opens without a script", async () => {
    const { request } = setup();
    const page = await (await request("/settings", { headers: { Cookie: "saved-music-app=deezer" } })).text();
    expect(page).toContain('<details class="open-links"><summary class="row">');
    expect(page).not.toContain("<details open");
    expect(page).toContain('<ul aria-label="Open links in">');
  });

  it.each([
    [
      "de",
      "Einstellungen",
      [
        '<h1 class="sr-only">Einstellungen</h1>',
        'aria-label="Zurück" title="Zurück"',
        '<span class="name">Links öffnen in</span><span class="value">Jedes Mal fragen</span>',
        "Datenschutz und Nutzungsbedingungen",
        "Quellcode",
        '<html lang="de">',
      ],
    ],
    [
      "en",
      "Settings",
      [
        '<h1 class="sr-only">Settings</h1>',
        'aria-label="Back" title="Back"',
        '<span class="name">Open links in</span><span class="value">Ask each time</span>',
        "Privacy and terms",
        "Source code",
        '<html lang="en">',
      ],
    ],
  ] as const)("answers Accept-Language %s in its language", async (language, title, says) => {
    const { request } = setup();
    const response = await request("/settings", asking(language));
    expect(response.headers.get("Vary")).toBe("Accept, Accept-Language, User-Agent");
    const page = await response.text();
    expect(page).toContain(`<title>${title} · boppin</title>`);
    for (const text of says) expect(page).toContain(text);
  });

  it.each([
    [
      "an iPhone",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
      /<section class="app-card">.*<h2>boppin for iPhone<\/h2>.*<a class="btn primary" href="https:\/\/apps\.apple\.com\/app\/id6841894901">App Store<svg/s,
    ],
    [
      "an Android phone, while Google Play's listing is in a test",
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36",
      /<section class="app-card">.*<h2>boppin for Android<\/h2>.*<a class="btn primary" href="https:\/\/groups\.google\.com\/g\/bopping-test">Test group<svg.*<a class="btn primary" href="https:\/\/play\.google\.com\/apps\/testing\/de\.boppin">Google Play \(test\)<svg/s,
    ],
  ] as const)("ends on the card for the boppin app as %s sees it", async (_, userAgent, card) => {
    const { request } = setup();
    const page = await (await request("/settings", { headers: { "User-Agent": userAgent } })).text();
    expect(page).toMatch(card);
  });

  it("names the Saved music app in German too", async () => {
    const { request } = setup();
    const page = await (await request("/settings", asking("de", { Cookie: "saved-music-app=apple" }))).text();
    expect(openLinksInSays(page)).toBe("Apple Music");
  });

  it("gives an agent its rows in English markdown", async () => {
    const { request } = setup();
    const asked = await (
      await request("/settings", {
        headers: { Accept: "text/markdown", "Accept-Language": "de", Cookie: "saved-music-app=apple" },
      })
    ).text();
    expect(asked).toContain("# Settings\n\nOpen links in: Apple Music");
    expect(asked).toContain(`[Privacy and terms](${ORIGIN}/privacy)`);
    expect(asked).toContain("[Source code](https://github.com/IIxauII/boppin)");
  });
});

describe("picking on the Settings page", () => {
  const SAVED_FOR_A_YEAR = (musicApp: string) =>
    `saved-music-app=${musicApp}; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax`;

  it("saves a music app for a year and goes back to Settings, which names it, folded and with no notice", async () => {
    const { request } = setup();
    const pick = openLinksIn(
      await (await request("/settings", { headers: { Cookie: "saved-music-app=spotify" } })).text(),
    ).find((entry) => entry.name === "Apple Music");
    const response = await request(pick!.href, { headers: { Cookie: "saved-music-app=spotify" } });
    expect(response.status).toBe(302);
    expect(response.headers.get("Set-Cookie")).toBe(SAVED_FOR_A_YEAR("apple"));
    expect(response.headers.get("Location")).toBe("/settings");

    const page = await (await request("/settings", { headers: { Cookie: "saved-music-app=apple" } })).text();
    expect(openLinksInSays(page)).toBe("Apple Music");
    expect(page).not.toContain("<details open");
    expect(page).not.toContain('class="notice"');
  });

  it("saves a first music app for a browser that has none", async () => {
    const { request } = setup();
    const pick = openLinksIn(await (await request("/settings")).text()).find((entry) => entry.name === "Tidal");
    const response = await request(pick!.href);
    expect(response.headers.get("Set-Cookie")).toBe(SAVED_FOR_A_YEAR("tidal"));
    expect(response.headers.get("Location")).toBe("/settings");
  });

  it("Ask each time clears the Saved music app and goes back to Settings, which names Ask each time", async () => {
    const { request } = setup();
    const ask = openLinksIn(
      await (await request("/settings", { headers: { Cookie: "saved-music-app=spotify" } })).text(),
    ).find((entry) => entry.name === "Ask each time");
    const response = await request(ask!.href, { headers: { Cookie: "saved-music-app=spotify" } });
    expect(response.headers.get("Set-Cookie")).toBe(
      "saved-music-app=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax",
    );
    expect(response.headers.get("Location")).toBe("/settings");
    const page = await (await request(response.headers.get("Location")!)).text();
    expect(openLinksInSays(page)).toBe("Ask each time");
    expect(page).not.toContain('class="notice"');
  });

  it("leaves a bop page's Stop auto-opening going back to that bop page with its notice", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    const bopPage = await (await request(`/s/${id}?show=1`, { headers: { Cookie: "saved-music-app=deezer" } })).text();
    expect(bopPage).toContain(`<a href="/change?id=${id}" rel="nofollow">Stop auto-opening Deezer</a>`);
    const response = await request(`/change?id=${id}`, { headers: { Cookie: "saved-music-app=deezer" } });
    expect(response.headers.get("Location")).toBe(`/s/${id}?stopped=deezer`);
    expect(await (await request(response.headers.get("Location")!)).text()).toContain(
      "Links won&#39;t open in Deezer automatically any more.",
    );
  });
});

describe("the landing page's Settings button and no footer", () => {
  it("has the Settings button, a link to Settings named Settings, in every state", async () => {
    const { request } = setup();
    const pages = [
      await request("/"),
      await request("/", { headers: { Cookie: "saved-music-app=deezer" } }),
      await postForm(request, "not a link"),
    ];
    for (const response of pages) {
      const page = await response.text();
      expect(page).toContain(
        '<a class="settings-button round" href="/settings" aria-label="Settings" title="Settings">',
      );
    }
  });

  it("has no footer, no Saved music app and no notice, whatever the address says", async () => {
    const { request } = setup();
    for (const path of ["/", "/?stopped=tidal", "/?switched=apple"]) {
      const page = await (await request(path, { headers: { Cookie: "saved-music-app=apple" } })).text();
      expect(page, path).not.toContain("<footer");
      expect(page, path).not.toContain("Apple Music</span>");
      expect(page, path).not.toContain('class="notice"');
      expect(page, path).not.toContain("/change");
    }
  });

  it("leaves the footer on every other page", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    for (const path of [`/s/${id}`, "/privacy", "/support", "/nothing-here"]) {
      expect(await (await request(path)).text(), path).toContain('<footer class="foot">');
    }
  });
});

describe("GET /robots.txt and /sitemap.xml", () => {
  it("lets search engines in, keeps them off /api/, says AI may use the pages, and points them at the sitemap on this host", async () => {
    const { request } = setup();
    const response = await request("/robots.txt");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await response.text()).toBe(
      `User-agent: *\nAllow: /\nDisallow: /api/\nContent-Signal: search=yes, ai-input=yes, ai-train=yes\n\nSitemap: ${ORIGIN}/sitemap.xml\n`,
    );
  });

  it("lists the indexed pages, and no bop page, as a Sitemaps protocol urlset", async () => {
    const { request } = setup();
    const response = await request("/sitemap.xml");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/xml; charset=utf-8");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await response.text()).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        `  <url><loc>${ORIGIN}/</loc></url>\n` +
        `  <url><loc>${ORIGIN}/privacy</loc></url>\n` +
        `  <url><loc>${ORIGIN}/support</loc></url>\n` +
        "</urlset>\n",
    );
    expect((await request("/sitemap.xml", { method: "HEAD" })).status).toBe(200);
  });
});

describe("GET /privacy", () => {
  it("shows the Privacy policy and terms page under the same security headers as every page, and lets search engines index it", async () => {
    const { request } = setup();
    const response = await request("/privacy");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Content-Security-Policy")).toMatch(
      /^default-src 'none'; style-src 'nonce-[^']+'; script-src 'nonce-[^']+'; img-src /,
    );
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const page = await response.text();
    expect(page).toContain("<title>Privacy policy and terms · boppin</title>");
    expect(page).toContain("<h1>Privacy policy and terms</h1>");
    expect(page).not.toContain('name="robots"');
    expect((await request("/privacy", { method: "HEAD" })).status).toBe(200);
  });

  it("says boppin uses YouTube API Services, links Google's Privacy Policy, and binds users to YouTube's Terms of Service", async () => {
    const { request } = setup();
    const page = await (await request("/privacy")).text();
    expect(page).toContain("boppin uses YouTube API Services");
    expect(page).toContain('<a href="https://www.google.com/policies/privacy">Google Privacy Policy</a>');
    expect(page).toContain("you agree to be bound by the");
    expect(page).toContain('<a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>');
  });

  it("names what boppin reads and keeps about its reader, and how long it is kept", async () => {
    const { request } = setup();
    const page = await (await request("/privacy")).text();
    const sections = [...page.matchAll(/<h3 id="([^"]+)">/g)].map((match) => match[1]);
    expect(sections).toEqual(["logs", "country", "saved-music-app", "pasted", "cover-art"]);
    expect(page).toContain(
      "legitimate interest in running the service you use and keeping it working (Art. 6(1)(f) GDPR)",
    );
    expect(page).toContain("a cookie named <code>saved-music-app</code>, kept for one year");
    expect(page).toContain("your IP address, your browser or the boppin app, and your approximate location");
    expect(page).toContain("The logs and traces are deleted after 7 days.");
    expect(page).toContain("boppin reads the country Cloudflare gives for your connection");
    expect(page).toContain("so that app&#39;s servers see your IP address and your browser or the boppin app");
  });

  it("says what the boppin apps keep on the device, and how to remove it", async () => {
    const { request } = setup();
    const page = await (await request("/privacy")).text();
    expect(page).toContain(
      "and in a boppin app as a setting. The boppin apps keep a few other settings there too, such as whether you&#39;ve seen the first-open slides.",
    );
    expect(page).toContain("deleting a boppin app removes its settings");
    expect(page).not.toContain("crash");
  });

  it("says a pasted link is kept without its sharing code, that typed words go to Deezer and into a trace, and that searches are limited by IP address", async () => {
    const { request } = setup();
    const page = await (await request("/privacy")).text();
    expect(page).toContain(
      "It is kept without anything after its address, such as a sharing code, and with nothing that says who it came from.",
    );
    expect(page).toContain(
      "Words you type to find a song go to Deezer, which does the search, with nothing that says who typed them. boppin does not keep them, apart from the trace above.",
    );
    expect(page).toContain(
      "One request in ten also gets a trace of how long each step took, which can hold the words of a song search.",
    );
    expect(page).toContain(
      "boppin uses this only to find faults and stop abuse, for example by limiting how many song searches one IP address can make.",
    );
    expect(page).toContain(
      "receive song details and song links only, and Deezer the words of a song search, never anything about you.",
    );
  });

  it("says nothing of how boppin works that is not about its reader", async () => {
    const { request } = setup();
    for (const language of ["en", "de"]) {
      const main =
        /<main[\s\S]*<\/main>/.exec(
          await (await request("/privacy", { headers: { "Accept-Language": language } })).text(),
        )?.[0] ?? "";
      for (const detail of [
        "ISRC",
        "album",
        "Album",
        "log line",
        "Logzeile",
        "analytics",
        "Analyse",
        "one minute",
        "eine Minute",
      ])
        expect(main).not.toContain(detail);
      for (const section of ['id="bops"', 'id="song-search"', 'id="apps"', 'id="youtube"', 'id="changes"'])
        expect(main).not.toContain(section);
    }
  });

  it("names the reader's rights, deletion by boppin's own address, and that address as the only one to write to", async () => {
    const { request } = setup();
    const page = await (await request("/privacy")).text();
    for (const right of ["access", "erasure", "object", "complain to a data protection supervisory authority"])
      expect(page).toContain(right);
    expect(page).toContain(
      'To use them, or to ask for data about you or a bop to be deleted, write to <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>.',
    );
    expect(new Set([...page.matchAll(/mailto:([^"]+)/g)].map((match) => match[1]))).toEqual(
      new Set(["boppin@boppin.de"]),
    );
    expect(page.toLowerCase()).not.toContain("gmail");
    expect(page).not.toMatch(/\[[A-Z ]+\]/);
  });

  it("gives boppin's address as the contact and the public issue list as a second route for bugs, before what boppin keeps", async () => {
    const { request } = setup();
    const page = await (await request("/privacy")).text();
    const contact = /<h2 id="contact">Contact<\/h2>([\s\S]*?)<h2 /.exec(page)?.[1] ?? "";
    expect(contact).toContain(
      'Write to <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>. Bugs can also go to <a href="https://github.com/IIxauII/boppin/issues">boppin&#39;s public issue list on GitHub</a>.',
    );
    expect(contact).not.toContain("tracker");
    expect(page.indexOf('id="contact"')).toBeLessThan(page.indexOf('id="what"'));
  });

  it("covers boppin.de and the boppin apps, and never says that nothing is collected", async () => {
    const { request } = setup();
    for (const language of ["en", "de"]) {
      const page = await (await request("/privacy", { headers: { "Accept-Language": language } })).text();
      const main = /<main[\s\S]*<\/main>/.exec(page)?.[0] ?? "";
      expect(main).not.toMatch(
        /collects? nothing|nothing is collected|collects? no data|no data is collected|sammelt (nichts|keine Daten)|erhebt (nichts|keine Daten)|keine Daten (gesammelt|erhoben)/i,
      );
    }
    expect(await (await request("/privacy")).text()).toContain("This page covers boppin.de and the boppin apps.");
  });
});

describe("the privacy page's language", () => {
  const GERMAN = [
    '<html lang="de">',
    "<title>Datenschutzerklärung und Nutzungsbedingungen · boppin</title>",
    "<h1>Datenschutzerklärung und Nutzungsbedingungen</h1>",
    '<p class="updated">Zuletzt aktualisiert am 15. Dezember 2026</p>',
    '<h3 id="saved-music-app">Deine gespeicherte Musik-App</h3>',
    "im Browser als Cookie namens <code>saved-music-app</code>, ein Jahr lang, und in einer boppin-App als Einstellung.",
    "wähl in den Einstellungen von boppin.de unter „Links öffnen in“ „Jedes Mal fragen“",
    "so eine Aufzeichnung kann die Wörter einer Songsuche enthalten.",
    "etwa indem es begrenzt, wie viele Songsuchen eine IP-Adresse machen kann.",
    "Die Logs und Aufzeichnungen werden nach 7 Tagen gelöscht.",
    '<h3 id="pasted">Was du einfügst, teilst oder tippst</h3>',
    "Er wird ohne alles gespeichert, was nach seiner Adresse kommt, etwa einen Teilen-Code, und ohne etwas, das sagt, von wem er kommt.",
    "Die boppin-Apps speichern dort noch ein paar weitere Einstellungen, etwa ob du die Folien beim ersten Öffnen gesehen hast.",
    "Cover werden direkt von der Musik-App geladen, von der sie kommen",
    "boppin nutzt die YouTube API Services, um Songs in YouTube Music zu finden.",
    "Diese Seite gilt für boppin.de und die boppin-Apps.",
    '<h2 id="contact">Kontakt</h2>',
    'Schreib an <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>. Fehler kannst du auch in der <a href="https://github.com/IIxauII/boppin/issues">öffentlichen Issue-Liste von boppin auf GitHub</a> melden.',
    'Um sie zu nutzen oder um Daten über dich oder einen Bop löschen zu lassen, schreib an <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>.',
    '<a href="https://www.google.com/policies/privacy">Datenschutzerklärung von Google</a>',
    '<a href="https://www.youtube.com/t/terms">Nutzungsbedingungen von YouTube</a>',
    '<a href="/">Bop teilen</a>',
    'aria-label="boppin, Startseite"',
    '<a href="/privacy">Datenschutzerklärung und Nutzungsbedingungen</a>',
  ];
  const ENGLISH = [
    '<html lang="en">',
    "<title>Privacy policy and terms · boppin</title>",
    "<h1>Privacy policy and terms</h1>",
    '<p class="updated">Last updated 15 December 2026</p>',
    '<h3 id="saved-music-app">Your saved music app</h3>',
    "in a browser as a cookie named <code>saved-music-app</code>, kept for one year, and in a boppin app as a setting.",
    "choose “Ask each time” under “Open links in” in boppin.de&#39;s Settings",
    "which can hold the words of a song search.",
    "The logs and traces are deleted after 7 days.",
    "This page covers boppin.de and the boppin apps.",
    '<h2 id="contact">Contact</h2>',
    'Write to <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>. Bugs can also go to <a href="https://github.com/IIxauII/boppin/issues">boppin&#39;s public issue list on GitHub</a>.',
    '<h3 id="pasted">What you paste, share or type</h3>',
    '<a href="https://www.google.com/policies/privacy">Google Privacy Policy</a>',
    '<a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>',
    '<a href="/">Share a bop</a>',
    'aria-label="boppin, home"',
    '<a href="/privacy">Privacy policy and terms</a>',
  ];
  const ASKED = [
    ["de", GERMAN],
    ["en", ENGLISH],
    ["fr", ENGLISH],
    [null, ENGLISH],
  ] as const;

  it.each(ASKED)("answers Accept-Language %s in its language", async (language, says) => {
    const { request } = setup();
    const response = await request("/privacy", { headers: language === null ? {} : { "Accept-Language": language } });
    expect(response.status).toBe(200);
    expect(response.headers.get("Vary")).toBe("Accept, Accept-Language");
    const page = await response.text();
    for (const text of says) expect(page).toContain(text);
  });

  it("has the same sections in both languages, and neither calls itself the binding one", async () => {
    const { request } = setup();
    const ids = (page: string) => [...page.matchAll(/<h[23] id="([^"]+)">/g)].map((match) => match[1]);
    const english = await (await request("/privacy")).text();
    const german = await (await request("/privacy", { headers: { "Accept-Language": "de" } })).text();
    expect(ids(german)).toEqual(ids(english));
    for (const page of [english, german]) expect(page).not.toMatch(/binding|prevail|maßgeblich|verbindlich|Vorrang/i);
  });

  it("keeps the markdown English for a reader who asks for German", async () => {
    const { request } = setup();
    const english = await (await request("/privacy", { headers: { Accept: "text/markdown" } })).text();
    const asked = await (
      await request("/privacy", { headers: { Accept: "text/markdown", "Accept-Language": "de" } })
    ).text();
    expect(asked).toBe(english);
    expect(asked).toContain("# Privacy policy and terms\n\nLast updated 15 December 2026");
  });
});

describe("the Privacy policy and terms link", () => {
  const LINK = '<a href="/privacy">Privacy policy and terms</a>';

  it("is on a bop page, the not-found page, the support page and as a row of Settings", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    for (const path of [`/s/${id}`, "/s/AAAAAAAA", "/nothing-here", "/support"]) {
      expect(await (await request(path)).text(), path).toContain(LINK);
    }
    expect(await (await request("/settings")).text()).toContain(
      '<a class="row" href="/privacy"><span class="name">Privacy and terms</span>',
    );
  });

  it("is on the page for an error boppin didn't expect", async () => {
    const router = createRouter({
      looksFor: () => {
        throw new Error("no store");
      },
      suggestFor: () => {
        throw new Error("no suggestions");
      },
    });
    const response = await router.fetch(new Request(`${ORIGIN}/`), env, createExecutionContext());
    expect(response.status).toBe(500);
    expect(await response.text()).toContain(LINK);
  });

  it("is not on the landing page in any state: its Settings button leads to Settings, which has it", async () => {
    const { request } = setup();
    await paste(request, SPOTIFY_LINK);
    const pages = [
      await request("/"),
      await request("/", { headers: { Cookie: "saved-music-app=deezer" } }),
      await postForm(request, "not a link"),
    ];
    for (const response of pages) expect(await response.text()).not.toContain('href="/privacy"');
  });
});

describe("the error pages' language", () => {
  const GERMAN = {
    missingPage: ["<title>404 · boppin</title>", "<h1>404</h1>", "<p>Diese Seite gibt es nicht.</p>"],
    missingBop: [
      "<h1>Diesen Link gibt es nicht</h1>",
      "<p>Vielleicht ist ein Tippfehler drin. Einen neuen erstellst du in ein paar Sekunden.</p>",
    ],
    failed: [
      "<h1>Etwas ist schiefgelaufen</h1>",
      "<p>Das liegt an boppin, nicht an dir. Versuch es gleich noch mal.</p>",
    ],
    layout: [
      '<html lang="de">',
      '<meta name="description" content="Füg einen Songlink ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.">',
      'aria-label="boppin, Startseite"',
      '<a class="btn primary" href="/">Songlink umwandeln</a>',
      '<a href="/privacy">Datenschutzerklärung und Nutzungsbedingungen</a>',
    ],
  };
  const ENGLISH = {
    missingPage: ["<title>404 · boppin</title>", "<h1>404</h1>", "<p>That page doesn&#39;t exist.</p>"],
    missingBop: [
      "<h1>This link doesn&#39;t exist</h1>",
      "<p>It may have been mistyped. You can make a new one in a few seconds.</p>",
    ],
    failed: ["<h1>Something went wrong</h1>", "<p>That&#39;s on boppin, not on you. Try again in a moment.</p>"],
    layout: [
      '<html lang="en">',
      '<meta name="description" content="Paste a song link or search for a song, get one short link that opens in every music app.">',
      'aria-label="boppin, home"',
      '<a class="btn primary" href="/">Convert a song link</a>',
      '<a href="/privacy">Privacy policy and terms</a>',
    ],
  };
  const ASKED = [
    ["de", GERMAN],
    ["en", ENGLISH],
    ["fr", ENGLISH],
    [null, ENGLISH],
  ] as const;

  /** A router whose every route fails, for the page of an error boppin didn't expect. */
  function failing(): ReturnType<typeof createRouter> {
    const fail = (): never => {
      throw new Error("no store");
    };
    return createRouter({ looksFor: fail, suggestFor: fail });
  }

  it.each(ASKED)(
    "answers Accept-Language %s with the missing page, missing bop and failure pages in its language",
    async (language, expected) => {
      const { request } = setup();
      const pages = [
        [await request("/nothing-here", asking(language)), 404, expected.missingPage],
        [await request("/s/AAAAAAAA", asking(language)), 404, expected.missingBop],
        [
          await failing().fetch(new Request(`${ORIGIN}/`, asking(language)), env, createExecutionContext()),
          500,
          expected.failed,
        ],
      ] as const;
      for (const [response, status, says] of pages) {
        expect(response.status).toBe(status);
        expect(response.headers.get("Vary")).toBe("Accept, Accept-Language");
        const page = await response.text();
        for (const text of [...says, ...expected.layout]) expect(page).toContain(text);
      }
    },
  );

  it("keeps the markdown of an error page English for a reader who asks for German", async () => {
    const { request } = setup();
    const response = await request("/nothing-here", { headers: { Accept: "text/markdown", "Accept-Language": "de" } });
    expect(response.status).toBe(404);
    const text = await response.text();
    expect(text).toContain(
      'description: "Paste a song link or search for a song, get one short link that opens in every music app."',
    );
    expect(text).toContain("# 404\n\nThat page doesn't exist.");
    expect(text).toContain(`[Convert a song link](${ORIGIN}/)`);
  });
});

describe("the landing page's language", () => {
  const GERMAN = {
    page: [
      '<html lang="de">',
      '<meta name="description" content="Füg einen Songlink von Spotify, Apple Music, Deezer, Audiomack, QQ Music oder Bandcamp ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.">',
      'aria-label="boppin, Startseite"',
      '<a class="settings-button round" href="/settings" aria-label="Einstellungen" title="Einstellungen">',
    ],
    preview: [
      '<meta property="og:title" content="boppin">',
      '<meta property="og:description" content="Füg einen Songlink ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.">',
      '<meta name="twitter:description" content="Füg einen Songlink ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.">',
    ],
  };
  const ENGLISH = {
    page: [
      '<html lang="en">',
      '<meta name="description" content="Paste a song link from Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp, or search for a song, and get one short link that opens in every music app.">',
      'aria-label="boppin, home"',
      '<a class="settings-button round" href="/settings" aria-label="Settings" title="Settings">',
    ],
    preview: [
      '<meta property="og:title" content="boppin">',
      '<meta property="og:description" content="Paste a song link or search for a song, get one short link that opens in every music app.">',
      '<meta name="twitter:description" content="Paste a song link or search for a song, get one short link that opens in every music app.">',
    ],
  };
  const ASKED = [
    ["de", GERMAN],
    ["en", ENGLISH],
    ["fr", ENGLISH],
    [null, ENGLISH],
  ] as const;

  it.each(ASKED)(
    "answers Accept-Language %s with the landing page and its Settings button in its language",
    async (language, expected) => {
      const { request } = setup();
      const landing = await request("/", asking(language));
      expect(landing.status).toBe(200);
      expect(landing.headers.get("Vary")).toBe("Accept, Accept-Language");
      const page = await landing.text();
      for (const text of [...expected.page, ...expected.preview]) expect(page).toContain(text);
    },
  );

  it.each(ASKED)(
    "gives a Preview bot asking for %s the landing page's link preview in its language",
    async (language, expected) => {
      const { request } = setup();
      const page = await (await request("/", asking(language, { "User-Agent": "WhatsApp/2.23.20.0 A" }))).text();
      for (const text of expected.preview) expect(page).toContain(text);
    },
  );

  it("keeps the landing page's markdown English for a reader who asks for German", async () => {
    const { request } = setup();
    const response = await request("/", { headers: { Accept: "text/markdown", "Accept-Language": "de" } });
    expect(response.headers.get("Content-Type")).toContain("text/markdown");
    const text = await response.text();
    expect(text).toContain(
      '---\ntitle: "boppin"\ndescription: "Paste a song link from Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp, or search for a song, and get one short link that opens in every music app."\n',
    );
    expect(text).toContain(
      "# boppin\n\nPaste a song link or search for a song, get one short link that opens in every music app.",
    );
    expect(text).toContain("a song link from Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp.");
  });
});

describe("the Paste box's language", () => {
  const GERMAN = {
    box: [
      '<label class="sr-only" for="url">Songlink oder -name</label>',
      'placeholder="Link einfügen oder suchen"',
      'aria-label="Eingabe löschen"',
      '<span class="label">bop</span>',
    ],
    scripts: [
      'data-bopping="bopping"',
      'data-list-label="Songs"',
      'data-note-finding="Songs werden gesucht"',
      'data-note-none="Kein Song gefunden. Versuch es mit anderen Wörtern oder füg einen Link ein."',
      'data-note-short="Schreib weiter: Eine Songsuche braucht mindestens 3 Buchstaben."',
      'data-note-empty="Füg einen Songlink ein oder such nach einem Song."',
      'data-note-limit="Nicht so schnell. Versuch es in einer Minute noch mal oder füg einen Link ein."',
      'data-note-down="Die Songsuche geht gerade nicht. Versuch es in einer Minute noch mal oder füg einen Link ein."',
      'data-link-row="Diesen Link boppen"',
      'data-isrc-row="Diesen ISRC boppen"',
    ],
  };
  const ENGLISH = {
    box: [
      '<label class="sr-only" for="url">Song link or name</label>',
      'placeholder="Paste a link or search"',
      'aria-label="Clear"',
      '<span class="label">bop</span>',
    ],
    scripts: [
      'data-bopping="bopping"',
      'data-list-label="Songs"',
      'data-note-finding="Finding songs"',
      'data-note-none="No song found. Try other words, or paste a link."',
      'data-note-short="Keep typing: a song search needs 3 letters."',
      'data-note-empty="Paste a song link, or search for a song."',
      'data-note-limit="Hold your horses. Try again in a minute, or paste a link."',
      'data-note-down="Song search isn&#39;t working right now. Try again in a minute, or paste a link."',
      'data-link-row="Bop this link"',
      'data-isrc-row="Bop this ISRC"',
    ],
  };
  const ASKED = [
    ["de", GERMAN],
    ["en", ENGLISH],
    ["fr", ENGLISH],
    [null, ENGLISH],
  ] as const;

  function bodyTag(page: string): string {
    return /<body[^>]*>/.exec(page)?.[0] ?? "";
  }

  it.each(ASKED)(
    "gives the Paste box and its scripts their texts for Accept-Language %s",
    async (language, expected) => {
      const { request } = setup();
      const page = await (await request("/", asking(language))).text();
      for (const text of expected.box) expect(page).toContain(text);
      for (const text of expected.scripts) expect(bodyTag(page)).toContain(text);
    },
  );

  it("gives a failed form paste's Paste box its texts in the reader's language", async () => {
    const { request } = setup();
    const response = await request("/api/v1/paste", {
      method: "POST",
      body: new URLSearchParams({ url: "https://example.com/not-a-song" }),
      headers: { "Content-Type": "application/x-www-form-urlencoded", "Accept-Language": "de" },
    });
    const page = await response.text();
    for (const text of GERMAN.box) expect(page).toContain(text);
    for (const text of GERMAN.scripts) expect(bodyTag(page)).toContain(text);
  });

  it("leaves the reader-facing texts out of the page's script, which reads them from the page", async () => {
    const { request } = setup();
    for (const language of ["de", null]) {
      const page = await (await request("/", asking(language))).text();
      const script = /<script[^>]*>([\s\S]*?)<\/script>/.exec(page)?.[1] ?? "";
      expect(script).not.toBe("");
      for (const text of [...ENGLISH.scripts, ...GERMAN.scripts]) {
        const said = text.replace(/^[^"]*"|"$/g, "").replaceAll("&#39;", "'");
        if (said === "bopping" || said === "Songs") continue;
        expect(script).not.toContain(said);
      }
      expect(script).not.toContain('aria-label="Songs"');
      expect(script).not.toContain('? "bopping"');
    }
  });
});

describe("the bop page's language", () => {
  const PREVIEW_BOT = "WhatsApp/2.23.20.0 A";
  const SAVED = { Cookie: "saved-music-app=deezer" };

  /** What each visit says, `{id}` standing for the bop's share ID. */
  const GERMAN = {
    page: [
      '<html lang="de">',
      '<meta name="description" content="Hör den Song in deiner Musik-App.">',
      '<meta property="og:description" content="Hör den Song in deiner Musik-App.">',
      '<span class="name"><span class="sr-only">In </span>Apple Music<span class="sr-only"> öffnen</span></span>',
      '<span class="name"><span class="sr-only">In </span>YouTube Music<span class="sr-only"> suchen</span></span>',
      '<nav class="music-apps" aria-label="Hören auf">',
      "Weitere Apps<span",
      'data-copy-failed="Kopieren fehlgeschlagen" data-copied="Kopiert" title="Link kopieren"',
      'data-copy-failed="Kopieren fehlgeschlagen" data-copied="Kopiert" data-flash-in="copy-said" aria-label="Link kopieren" title="Link kopieren"',
      'aria-label="Teilen" title="Teilen"',
      '<div class="save-offer" role="region" aria-label="Diese App merken" hidden>',
      "<p>Nächstes Mal direkt zu <span data-save-offer-name></span>? boppin-Links überspringen dann diese Seite.</p>",
      ">Ja, überspringen</a>",
      "data-save-offer-no>Jetzt nicht</button>",
      '<a href="/">Bop teilen</a>',
      'aria-label="boppin, Startseite"',
      '<a href="/privacy">Datenschutzerklärung und Nutzungsbedingungen</a>',
    ],
    saved: [
      '<p class="notice" role="status">Erledigt. In diesem Browser führen boppin-Links jetzt direkt zu Deezer. <a href="/change?id={id}" rel="nofollow">Rückgängig</a></p>',
      '<a href="/change?id={id}" rel="nofollow">Deezer nicht mehr automatisch öffnen</a>',
    ],
    opensHere: ['<p class="notice" role="status">Links öffnen sich für dich in Deezer.</p>'],
    stopped: ['<p class="notice" role="status">Links öffnen sich nicht mehr automatisch in Deezer.</p>'],
    preview: '<meta property="og:description" content="Hör den Song in deiner Musik-App.">',
  };
  const ENGLISH = {
    page: [
      '<html lang="en">',
      '<meta name="description" content="Listen on the music app you use.">',
      '<meta property="og:description" content="Listen on the music app you use.">',
      '<span class="name"><span class="sr-only">Open in </span>Apple Music</span>',
      '<span class="name">YouTube Music<span class="sr-only"> search</span></span>',
      '<nav class="music-apps" aria-label="Listen on">',
      "More apps<span",
      'data-copy-failed="Couldn&#39;t copy" data-copied="Copied" title="Copy link"',
      'data-copy-failed="Couldn&#39;t copy" data-copied="Copied" data-flash-in="copy-said" aria-label="Copy link" title="Copy link"',
      'aria-label="Share" title="Share"',
      '<div class="save-offer" role="region" aria-label="Remember this app" hidden>',
      "<p>Go straight to <span data-save-offer-name></span> next time? boppin links will skip this page.</p>",
      ">Yes, skip it</a>",
      "data-save-offer-no>Not now</button>",
      '<a href="/">Share a bop</a>',
      'aria-label="boppin, home"',
      '<a href="/privacy">Privacy policy and terms</a>',
    ],
    saved: [
      '<p class="notice" role="status">Done. In this browser, boppin links now go straight to Deezer. <a href="/change?id={id}" rel="nofollow">Undo</a></p>',
      '<a href="/change?id={id}" rel="nofollow">Stop auto-opening Deezer</a>',
    ],
    opensHere: ['<p class="notice" role="status">Links open in Deezer for you.</p>'],
    stopped: ['<p class="notice" role="status">Links won&#39;t open in Deezer automatically any more.</p>'],
    preview: '<meta property="og:description" content="Listen on the music app you use.">',
  };
  const ASKED = [
    ["de", GERMAN],
    ["en", ENGLISH],
    ["fr", ENGLISH],
    [null, ENGLISH],
  ] as const;

  async function seeded(): Promise<{ id: string; request: Requester }> {
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    return { id, request };
  }

  async function says(response: Response, texts: readonly string[], id: string): Promise<void> {
    expect(response.status).toBe(200);
    expect(response.headers.get("Vary")).toBe("Accept, Accept-Language");
    const page = await response.text();
    for (const text of texts) expect(page).toContain(text.replaceAll("{id}", id));
  }

  it.each(ASKED)(
    "answers Accept-Language %s with the bop page and its notices in its language",
    async (language, expected) => {
      const { id, request } = await seeded();
      await says(await request(`/s/${id}`, asking(language)), expected.page, id);
      await says(await request(`/s/${id}?show=1&saved=deezer`, asking(language, SAVED)), expected.saved, id);
      await says(await request(`/s/${id}?show=1`, asking(language, SAVED)), expected.opensHere, id);
      const undone = await request(`/change?id=${id}`, asking(language, SAVED));
      await says(await request(undone.headers.get("Location")!, asking(language)), expected.stopped, id);
    },
  );

  it.each(ASKED)(
    "answers a Preview bot asking with Accept-Language %s with the link preview in its language",
    async (language, expected) => {
      const { id, request } = await seeded();
      const response = await request(`/s/${id}`, asking(language, { "User-Agent": PREVIEW_BOT }));
      await says(response, [expected.preview], id);
    },
  );

  it("keeps the markdown of a bop page English for a reader who asks for German", async () => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`, asking("de", { Accept: "text/markdown" }));
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).toContain('\ndescription: "Listen on the music app you use."\n');
    expect(text).toContain("# Never Gonna Give You Up");
    expect(text).toContain("- Artist: Rick Astley");
    expect(text).toContain("## Listen on");
    expect(text).toContain("[YouTube Music](https://music.youtube.com/search?q=");
    expect(text).toContain(" (search)");
  });
});

describe("markdown for agents", () => {
  const MARKDOWN = { Accept: "text/markdown" };
  const BROWSER = { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" };

  async function markdownOf(response: Response): Promise<string> {
    expect(response.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("Vary")).toBe("Accept");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Content-Signal")).toBe("search=yes, ai-input=yes, ai-train=yes");
    expect(response.headers.get("Content-Security-Policy")).toBeNull();
    const text = await response.text();
    expect(response.headers.get("X-Markdown-Tokens")).toBe(
      String(Math.floor(new TextEncoder().encode(text).length / 4)),
    );
    expect(text.endsWith("\n")).toBe(true);
    return text;
  }

  it("answers the landing page in markdown: frontmatter from its meta tags, then how to make a link", async () => {
    const { request } = setup();
    const response = await request("/", { headers: MARKDOWN });
    expect(response.status).toBe(200);
    const text = await markdownOf(response);
    expect(text.startsWith(`---\ntitle: "boppin"\ndescription: "Paste a song link from `)).toBe(true);
    expect(text).toContain(`\nimage: "${ORIGIN}/og.png"\n---\n\n# boppin\n\n`);
    expect(text).toContain(
      `## Make a link\n\nPost the form field \`url\` (\`application/x-www-form-urlencoded\`) to ${ORIGIN}/api/v1/paste`,
    );
    expect(text).toContain(`[Privacy policy and terms](${ORIGIN}/privacy)`);
    expect(text).not.toMatch(/<[a-z]/);
  });

  it("keeps HTML for a browser and a request without Accept, and says the answer depends on Accept and the language", async () => {
    const { request } = setup();
    for (const init of [{ headers: BROWSER }, {}]) {
      const response = await request("/", init);
      expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
      expect(response.headers.get("Vary")).toBe("Accept, Accept-Language");
      expect(response.headers.get("Content-Signal")).toBeNull();
      expect(await response.text()).toContain("<!doctype html>");
    }
  });

  it("answers a bop page with the song, its short link and every music app's link, search links marked", async () => {
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    const response = await request(`/s/${id}`, { headers: MARKDOWN });
    expect(response.status).toBe(200);
    const text = await markdownOf(response);
    const html = await (await request(`/s/${id}`)).text();
    expect(text).toContain('title: "Never Gonna Give You Up – Rick Astley · boppin"');
    expect(text).toContain('image: "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673"');
    expect(text).toContain(`# Never Gonna Give You Up\n\n- Artist: Rick Astley\n`);
    expect(text).toContain(`- Short link: ${ORIGIN}/s/${id}\n\n## Listen on\n\n`);
    const listed = [...text.matchAll(/^- \[([^\]]+)\]\(([^)]+)\)( \(search\))?$/gm)].map((match) => ({
      href: match[2],
      search: match[3] !== undefined,
    }));
    expect(listed).toEqual(
      buttons(html).map((button) => ({ href: button.href.replaceAll("&amp;", "&"), search: button.search })),
    );
    expect(text).toContain(`- [Deezer](${DEEZER_LINK})\n`);
    // The HTML page's meta robots, which markdown has no place for.
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  });

  it("lets search engines index the markdown of the pages they may index as HTML", async () => {
    const { request } = setup();
    for (const path of ["/", "/privacy"])
      expect((await request(path, { headers: MARKDOWN })).headers.get("X-Robots-Tag")).toBeNull();
  });

  it("says a look is still running, while it runs", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    const text = await markdownOf(await request(`/s/${id}`, { headers: MARKDOWN }));
    expect(text).toContain("boppin is still looking for direct links. Ask again in 35 seconds for the ones it finds.");
  });

  it("answers a form post the way the paste box does, and the bop page it leads to with the short link", async () => {
    const { request } = setup();
    const posted = await request("/api/paste", {
      method: "POST",
      headers: { ...MARKDOWN, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url: SPOTIFY_LINK }).toString(),
    });
    expect(posted.status).toBe(303);
    const location = posted.headers.get("Location") ?? "";
    const id = /^\/s\/([0-9A-Za-z]{8})\?made=1$/.exec(location)?.[1];
    const text = await markdownOf(await request(location, { headers: MARKDOWN }));
    expect(text).toContain(`# Never Gonna Give You Up\n\n- Artist: Rick Astley\n`);
    expect(text).toContain(`- Short link: ${ORIGIN}/s/${id}\n`);
  });

  it("answers a refused paste with its message and status, and none of the paste", async () => {
    const { request } = setup();
    const response = await request("/api/paste", {
      method: "POST",
      headers: { ...MARKDOWN, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url: "https://example.com/<b>x</b>" }).toString(),
    });
    expect(response.status).toBe(422);
    const text = await markdownOf(response);
    expect(text).toContain("boppin doesn't know that site.");
    expect(text).not.toContain("example.com");
  });

  it("writes a refused paste's message in English when German is asked for", async () => {
    const { request } = setup();
    const response = await request("/api/paste", {
      method: "POST",
      headers: { ...MARKDOWN, "Accept-Language": "de", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url: "https://example.com/x" }).toString(),
    });
    expect(response.status).toBe(422);
    const text = await markdownOf(response);
    expect(text).toContain("boppin doesn't know that site. Paste a Spotify,");
    expect(text).not.toContain("kennt diese Website");
  });

  it("answers Privacy policy and terms with every heading and link the page has", async () => {
    const { request } = setup();
    const html = await (await request("/privacy")).text();
    const text = await markdownOf(await request("/privacy", { headers: MARKDOWN }));
    expect(text).toContain('title: "Privacy policy and terms · boppin"');
    expect(text).toContain("# Privacy policy and terms\n\nLast updated ");
    const headings = [...html.matchAll(/<h([23]) id="[^"]+">([^<]+)<\/h\1>/g)];
    expect(headings.length).toBeGreaterThan(5);
    for (const [, level, heading] of headings) expect(text).toContain(`\n${"#".repeat(Number(level))} ${heading}\n`);
    expect(text).toContain("[YouTube Terms of Service](https://www.youtube.com/t/terms)");
    expect(text).toContain("[Google Privacy Policy](https://www.google.com/policies/privacy)");
    expect(text).toContain("named `saved-music-app`");
    expect(text).toContain("[boppin@boppin.de](mailto:boppin@boppin.de)");
  });

  it("builds Privacy policy and terms only of the elements its markdown is read from", async () => {
    const { request } = setup();
    const html = await (await request("/privacy")).text();
    const main = /<main class="doc-wrap">[\s\S]*<\/main>/.exec(html)?.[0] ?? "";
    // The wordmark's link and logo carry no text; every other element is one docMarkdown knows.
    const tags = new Set([...main.matchAll(/<([a-z][a-z0-9]*)\b/g)].map((match) => match[1]));
    expect(
      [...tags].filter(
        (tag) => !["main", "a", "svg", "path", "h1", "h2", "h3", "p", "ul", "li", "code"].includes(tag as string),
      ),
    ).toEqual([]);
    expect(main).not.toMatch(/&(?!amp;|lt;|gt;|quot;|#39;)[a-z#0-9]+;/);
  });

  it("answers a missing page and a missing bop in markdown, with their 404", async () => {
    const { request } = setup();
    for (const [path, heading] of [
      ["/nothing-here", "# 404"],
      ["/s/AAAAAAAA", "# This link doesn't exist"],
    ] as const) {
      const response = await request(path, { headers: MARKDOWN });
      expect(response.status).toBe(404);
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
      const text = await markdownOf(response);
      expect(text).toContain(`${heading}\n\n`);
      expect(text).toContain(`[Convert a song link](${ORIGIN}/)`);
    }
  });

  it("leaves answers that are not pages as they are", async () => {
    const { request } = setup();
    expect((await request("/robots.txt", { headers: MARKDOWN })).headers.get("Content-Type")).toBe(
      "text/plain; charset=utf-8",
    );
    expect((await request("/sitemap.xml", { headers: MARKDOWN })).headers.get("Content-Type")).toBe(
      "application/xml; charset=utf-8",
    );
    expect((await request("/s/AAAAAAAA/links", { headers: MARKDOWN })).headers.get("Content-Type")).toBe(
      "application/json",
    );
  });
});

describe("GET /support", () => {
  it("shows the Support page under the same security headers as every page, and lets search engines index it", async () => {
    const { request } = setup();
    const response = await request("/support");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Content-Security-Policy")).toMatch(
      /^default-src 'none'; style-src 'nonce-[^']+'; script-src 'nonce-[^']+'; img-src /,
    );
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const page = await response.text();
    expect(page).toContain("<title>Support · boppin</title>");
    expect(page).toContain("<h1>Support</h1>");
    expect(page).not.toContain('name="robots"');
    expect((await request("/support", { method: "HEAD" })).status).toBe(200);
  });

  it("names boppin's own address to write to and the public tracker for bugs, and no person", async () => {
    const { request } = setup();
    const page = await (await request("/support")).text();
    expect(page).toContain('<a href="mailto:boppin@boppin.de">boppin@boppin.de</a>');
    expect(page).toContain('<a href="https://github.com/IIxauII/boppin/issues">');
    expect([...page.matchAll(/mailto:([^"]+)/g)].map((match) => match[1])).toEqual(["boppin@boppin.de"]);
    expect([...page.matchAll(/href="(https?:[^"]+)"/g)].map((match) => match[1])).toEqual([
      "https://github.com/IIxauII/boppin/issues",
    ]);
    expect(page.toLowerCase()).not.toContain("gmail");
    expect(page).not.toMatch(/\[[A-Z ]+\]/);
  });
});

describe("the support page's language", () => {
  const GERMAN = [
    '<html lang="de">',
    "<title>Hilfe · boppin</title>",
    "<h1>Hilfe</h1>",
    '<h2 id="share-sheet">boppin fehlt im Teilen-Menü</h2>',
    "dann „Links öffnen in“",
    "Im Browser geh auf boppin.de zu Einstellungen, dann „Links öffnen in“",
    '<h2 id="contact">Kontakt</h2>',
    'Schreib an <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>',
    'in <a href="https://github.com/IIxauII/boppin/issues">boppins öffentlichem Tracker auf GitHub</a> melden',
    '<a href="/">Bop teilen</a>',
    '<a href="/privacy">',
  ];
  const ENGLISH = [
    '<html lang="en">',
    "<title>Support · boppin</title>",
    "<h1>Support</h1>",
    '<h2 id="share-sheet">boppin isn&#39;t in the share sheet</h2>',
    "then “Open links in”",
    "In a browser, go to Settings on boppin.de, then “Open links in”",
    '<h2 id="contact">Get in touch</h2>',
    'Write to <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>',
    'go to <a href="https://github.com/IIxauII/boppin/issues">boppin&#39;s public tracker on GitHub</a>',
    '<a href="/">Share a bop</a>',
    '<a href="/privacy">',
  ];
  const ASKED = [
    ["de", GERMAN],
    ["de-AT,en;q=0.5", GERMAN],
    ["en", ENGLISH],
    ["fr", ENGLISH],
    [null, ENGLISH],
  ] as const;

  it.each(ASKED)(
    "answers Accept-Language %s in its language, with boppin's address and its tracker",
    async (language, says) => {
      const { request } = setup();
      const response = await request("/support", asking(language));
      expect(response.status).toBe(200);
      expect(response.headers.get("Vary")).toBe("Accept, Accept-Language");
      const page = await response.text();
      for (const text of says) expect(page).toContain(text);
    },
  );

  it("has the same sections in both languages", async () => {
    const { request } = setup();
    const ids = (page: string) => [...page.matchAll(/<h2 id="([^"]+)">/g)].map((match) => match[1]);
    const english = await (await request("/support")).text();
    const german = await (await request("/support", asking("de"))).text();
    expect(ids(english)).toEqual(["share-sheet", "wrong-song", "wrong-music-app", "contact"]);
    expect(ids(german)).toEqual(ids(english));
  });

  it("keeps the markdown English for a reader who asks for German", async () => {
    const { request } = setup();
    const english = await (await request("/support", { headers: { Accept: "text/markdown" } })).text();
    const asked = await (
      await request("/support", { headers: { Accept: "text/markdown", "Accept-Language": "de" } })
    ).text();
    expect(asked).toBe(english);
    expect(asked).toContain("# Support\n\n## boppin isn't in the share sheet");
    expect(asked).toContain("Write to [boppin@boppin.de](mailto:boppin@boppin.de) with any question about boppin.");
  });
});
