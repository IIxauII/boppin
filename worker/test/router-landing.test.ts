import { beforeEach, describe, expect, it } from "vitest";
import { bodyData, meta, pageOf, says, the } from "@boppin/website/test/page";
import { resetBops } from "./bops";
import { SPOTIFY_LINK } from "./song-links";
import { setup, postForm, paste, EVERY_SOURCE_MUSIC_APP_ON, SPOTIFY_SWITCHED_OFF } from "./router-setup";

beforeEach(resetBops);

const ALERT = '[role="alert"]';

describe("the source music apps the landing page names", () => {
  it("are the switched-on ones", async () => {
    const { request } = setup();
    expect(meta(await pageOf(await request("/")), "description")).toContain(
      "from Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp, or",
    );
    const everyOne = setup(undefined, { secrets: EVERY_SOURCE_MUSIC_APP_ON });
    expect(meta(await pageOf(await everyOne.request("/")), "description")).toContain(
      "from Spotify, Apple Music, Deezer, Tidal, Audiomack, QQ Music, Bandcamp or YouTube Music, or",
    );
    expect(says(await pageOf(await postForm(everyOne.request, "  ")), ALERT)).toBe(
      "Nothing to convert yet. Paste a Spotify, Apple Music, Deezer, Tidal, Audiomack, QQ Music, Bandcamp or YouTube Music song link, or search for a song.",
    );
  });
});

describe("a form post from the landing page", () => {
  it("takes a form post to the bop page as the Maker sees it, which a Receiver's address doesn't show", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    const maker = await pageOf(await request(`/s/${id}?made=1`));
    expect(says(maker, "h1")).toBe("Never Gonna Give You Up");
    expect(bodyData(maker).address).toBe(`/s/${id}`);
    expect(bodyData(await pageOf(await request(`/s/${id}`))).address).toBeUndefined();
  });

  it("lands a Maker with a Saved music app on the bop page, not in the music app", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    expect((await request(`/s/${id}`, { headers: { Cookie: "saved-music-app=deezer" } })).status).toBe(302);
    const landed = await request(`/s/${id}?made=1`, { headers: { Cookie: "saved-music-app=deezer" } });
    expect(landed.status).toBe(200);
    expect(bodyData(await pageOf(landed))["auto-open"]).toBe("");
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
    const page = await pageOf(response);
    expect(says(page, ALERT)).toContain("boppin doesn't know that site.");
    expect(the(page, "input#url").getAttribute("value")).toBe('https://example.com/"><script>alert(1)</script>');
  });

  it("shows a failed form paste without the stopped notice, even when the address asks for one", async () => {
    const { request } = setup();
    const response = await request("/api/paste?stopped=tidal", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url: "https://example.com/x" }).toString(),
    });
    expect(response.status).toBe(422);
    const page = await pageOf(response);
    expect(says(page, ALERT)).toContain("boppin doesn't know that site.");
    expect(page.querySelectorAll(".notice")).toEqual([]);
  });

  it("puts back only the first 2048 characters of a long failed paste", async () => {
    const { request } = setup();
    const response = await request("/api/paste", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url: "a".repeat(3000) }).toString(),
    });
    expect(response.status).toBe(400);
    expect(the(await pageOf(response), "input#url").getAttribute("value")).toBe("a".repeat(2048));
  });
});

describe("the source music apps a Refusal names", () => {
  it("refuses a paste from a switched-off source music app, naming the switched-on ones to paste from instead", async () => {
    const { request } = setup();
    const response = await postForm(request, "https://tidal.com/browse/track/1781883");
    expect(response.status).toBe(422);
    expect(says(await pageOf(response), ALERT)).toBe(
      "Tidal links can't be converted yet. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.",
    );
  });

  it("says an before a first switched-on source music app whose name starts with a vowel", async () => {
    const { request } = setup(undefined, { sourceMusicApps: SPOTIFY_SWITCHED_OFF });
    expect(says(await pageOf(await postForm(request, SPOTIFY_LINK)), ALERT)).toBe(
      "Spotify links can't be converted yet. Paste an Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.",
    );
  });

  it("offers typing a song as well as pasting a link from a switched-on source music app when the box is empty", async () => {
    const { request } = setup();
    const response = await postForm(request, "  ");
    expect(response.status).toBe(400);
    expect(says(await pageOf(response), ALERT)).toBe(
      "Nothing to convert yet. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link, or search for a song.",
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
    expect(says(await pageOf(gone), "h1")).toBe("This link doesn't exist");
  });

  it.each(["/?r=", "/?r=nope", "/?r=%2F%2Fevil.example"])(
    "shows the paste box for %s, which holds no share ID",
    async (path) => {
      const { request } = setup();
      const response = await request(path);
      expect(response.status).toBe(200);
      const page = await pageOf(response);
      expect(page.querySelectorAll("form.convert")).toHaveLength(1);
      expect(page.querySelectorAll(ALERT)).toEqual([]);
    },
  );

  it("makes the bop of a pasted old landing address", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    expect(await paste(request, `https://boppin.de/?r=${id}`)).toBe(id);
  });
});
