import { beforeEach, describe, expect, it } from "vitest";
import { bodyData, meta, pageOf, says } from "@boppin/website/test/page";
import { resetBops } from "./bops";
import { SPOTIFY_LINK } from "./song-links";
import { setup, paste, EVERY_SOURCE_MUSIC_APP_ON } from "./router-setup";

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
  });
});

describe("the bop page a paste leads to", () => {
  it("shows the Maker the short link, which a Receiver's address doesn't show", async () => {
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
