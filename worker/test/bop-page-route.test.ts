import { describe, expect, it } from "vitest";
import { bodyData, pageOf, says } from "@boppin/website/test/page";
import { ID, store, type Visit, visit } from "./bop-page-visits";
import { SPOTIFY_LINK } from "./song-links";

describe("bopPageRoute: GET /s/<id>", () => {
  it("answers the id AAAAAAAA with a 404 saying the link doesn't exist", async () => {
    const response = await visit("AAAAAAAA", store().open);
    expect(response.status).toBe(404);
    const page = await pageOf(response);
    expect(says(page, "h1")).toBe("This link doesn't exist");
    expect(says(page, "main > p")).toBe("It may have been mistyped. You can make a new one in a few seconds.");
  });

  it("shows the bop page for a bop that exists, listening for nothing when no look runs", async () => {
    const response = await visit(ID, store().open);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    const page = await pageOf(response);
    expect(says(page, "h1")).toBe("Never Gonna Give You Up");
    expect(bodyData(page)).toEqual({ "saved-music-app": "" });
  });

  it("saves the music app named by ?music-app= and comes back to the page, which confirms it", async () => {
    const response = await visit(ID, store().open, { query: "?music-app=tidal" });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(`/s/${ID}?show=1&saved=tidal`);
    expect(response.headers.get("Set-Cookie")).toBe(
      "saved-music-app=tidal; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax",
    );
  });

  it("Auto-opens the Saved music app's real link, even while a look runs", async () => {
    for (const looking of [false, true]) {
      const response = await visit(ID, store(looking).open, { headers: { Cookie: "saved-music-app=spotify" } });
      expect(response.status).toBe(302);
      expect(response.headers.get("Location")).toBe(SPOTIFY_LINK);
    }
  });

  it.each([
    ["the page is asked for with ?show=1", { query: "?show=1", headers: { Cookie: "saved-music-app=spotify" } }],
    [
      "a Preview bot asks",
      { headers: { Cookie: "saved-music-app=spotify", "User-Agent": "Slackbot-LinkExpanding 1.0" } },
    ],
    ["the Saved music app has only a search link", { headers: { Cookie: "saved-music-app=tidal" } }],
  ])("shows the page instead of Auto-opening when %s", async (_, init: Visit) => {
    const response = await visit(ID, store().open, init);
    expect(response.status).toBe(200);
    expect(says(await pageOf(response), "h1")).toBe("Never Gonna Give You Up");
  });
});

describe("bopPageRoute: a bop page while a look runs", () => {
  it("tells the page where to listen while a look runs", async () => {
    const page = await pageOf(await visit(ID, store(true).open));
    expect(bodyData(page)).toMatchObject({
      live: `/api/v1/bops/${ID}/live`,
      bop: `/api/v1/bops/${ID}`,
    });
  });
});
