import { beforeEach, describe, expect, it } from "vitest";
import { CATALOG } from "@boppin/catalog";
import { musicAppButtons, pageOf, says } from "@boppin/website/test/page";
import { resetBops, storedTables } from "./bops";
import { DEEZER_LINK } from "./song-links";
import { setup, seeded } from "./router-setup";

beforeEach(resetBops);

const ARTWORK_HOSTS = CATALOG.flatMap((musicApp) => musicApp.artworkHosts ?? []);

describe("GET /s/<id>", () => {
  it("answers with the bop's page: its song, and the links found for it", async () => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    const page = await pageOf(response);
    expect(says(page, "h1")).toBe("Never Gonna Give You Up");
    const shown = musicAppButtons(page);
    expect(shown).toHaveLength(11);
    expect(shown.filter(({ search }) => !search).map(({ musicApp }) => musicApp)).toEqual([
      "spotify",
      "apple",
      "deezer",
    ]);
    expect(shown.find(({ musicApp }) => musicApp === "deezer")?.href).toBe(DEEZER_LINK);
  });

  it("orders the music apps by the reader's country and Saved music app", async () => {
    const { id, request } = await seeded();
    const firstThree = async (init: RequestInit) =>
      musicAppButtons(await pageOf(await request(`/s/${id}`, init)))
        .slice(0, 3)
        .map(({ musicApp }) => musicApp);
    expect(await firstThree({ cf: { country: "FR" } })).toEqual(["spotify", "deezer", "youtube"]);
    const saved = { cf: { country: "FR" }, headers: { Cookie: "saved-music-app=tidal" } };
    expect(await firstThree(saved)).toEqual(["tidal", "spotify", "deezer"]);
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
      expect(says(await pageOf(response), "main a.btn")).toBe("Convert a song link");
    }
  });

  it("shows the not-found page for an ID whose object holds no bop, and stores nothing for it", async () => {
    const { request } = setup();
    const response = await request("/s/Zz9Yy8Xx");
    expect(response.status).toBe(404);
    expect(says(await pageOf(response), "h1")).toBe("This link doesn't exist");
    expect(await storedTables("Zz9Yy8Xx")).toEqual([]);
  });
});
