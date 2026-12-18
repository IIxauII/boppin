import { beforeEach, describe, expect, it } from "vitest";
import { CATALOG } from "@boppin/catalog";
import { resetBops, seedBop, storedTables } from "./bops";
import { DEEZER_LINK } from "./song-links";
import { ORIGIN, setup, buttons, seeded } from "./router-requests";

beforeEach(resetBops);

describe("GET /s/<id>", () => {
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
});

describe("a bop page's music app buttons", () => {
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
      ...page.matchAll(
        /<a class="music-app [^>]*>.*?<\/span>(<span class="end" aria-hidden="true">.*?<\/span>)<\/a>/gu,
      ),
    ].map((match) => match[1]);
    expect(ends).toHaveLength(11);
    expect(new Set(ends).size).toBe(1);
    expect(ends[0]).toMatch(/<svg class="go" .*<svg class="find" /u);
    expect(page).not.toContain('class="tag"');
  });
});

const ARTWORK_HOSTS = CATALOG.flatMap((musicApp) => musicApp.artworkHosts ?? []);

describe("what a bop page shows from a music app", () => {
  it("starts every music app button with that music app's mark, hidden from screen readers and styled without inline style", async () => {
    const { id, request } = await seeded();
    const page = await (await request(`/s/${id}`)).text();
    const marked = [...page.matchAll(/<a class="music-app music-app-([\w-]+)[^>]*>(.*?)<\/a>/gu)];
    expect(marked).toHaveLength(11);
    for (const [, musicApp, inside] of marked) {
      expect(inside, musicApp).toMatch(
        /^<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="[^"]+" aria-hidden="true" focusable="false">.+?<\/svg><span class="name">/u,
      );
    }
    expect(page).not.toContain(" style=");
  });

  it("lets the page load cover art from every host the catalog accepts cover art from", async () => {
    const { id, request } = await seeded();
    const policy = (await request(`/s/${id}`)).headers.get("Content-Security-Policy")!;
    const imgSrc = policy
      .split("; ")
      .find((directive) => directive.startsWith("img-src "))!
      .split(" ")
      .slice(1);
    expect(ARTWORK_HOSTS).toContain("*.scdn.co");
    expect(imgSrc).toEqual(
      expect.arrayContaining(["'self'", "data:", ...ARTWORK_HOSTS.map((host) => `https://${host}`)]),
    );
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

describe("a bop page's link previews, sleeve and links", () => {
  it("leaves the YouTube API Services notice to Privacy policy and terms, which it links", async () => {
    const { id, request } = await seeded();
    const page = await (await request(`/s/${id}`)).text();
    expect(page).not.toContain("YouTube API Services");
    expect(page).toContain('<a href="/privacy">Privacy policy and terms</a>');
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
});

describe("the status GET /s/<id> answers with", () => {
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
});
