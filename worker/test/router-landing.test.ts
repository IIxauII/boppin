import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import { bodyData, matched } from "./helpers";
import { SPOTIFY_LINK } from "./song-links";
import { ORIGIN, setup, postForm, paste, EVERY_SOURCE_MUSIC_APP_ON, SPOTIFY_SWITCHED_OFF } from "./router-requests";

beforeEach(resetBops);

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
    const box = matched(/<input id="url"[^>]*>/u, page);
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
});

describe("a form post from the landing page", () => {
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

  it("lands a Maker with a Saved music app on the bop page, not in the music app", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    // Deezer has a real link for this bop, so without the marker the bop page Auto-opens it.
    expect((await request(`/s/${id}`, { headers: { Cookie: "saved-music-app=deezer" } })).status).toBe(302);
    const landed = await request(`/s/${id}?made=1`, { headers: { Cookie: "saved-music-app=deezer" } });
    expect(landed.status).toBe(200);
    expect(bodyData(await landed.text())["auto-open"]).toBe("");
  });
});

describe("a form post the landing page refuses", () => {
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
});

describe("the source music apps a Refusal names", () => {
  it("refuses a paste from a switched-off source music app, naming the switched-on ones to paste from instead", async () => {
    const { request } = setup();
    const response = await postForm(request, "https://tidal.com/browse/track/1781883");
    expect(response.status).toBe(422);
    expect(await response.text()).toContain(
      '<p class="error" id="error" role="alert">Tidal links can&#39;t be converted yet. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.</p>',
    );
  });

  it("says an before a first switched-on source music app whose name starts with a vowel", async () => {
    const { request } = setup(undefined, { sourceMusicApps: SPOTIFY_SWITCHED_OFF });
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
});

describe("an old landing address", () => {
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
