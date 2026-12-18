import { describe, expect, it } from "vitest";
import { linksRoute, liveRoute } from "../src/bop-page-route";
import type { LinksAnswer } from "@boppin/bop";
import { bodyData } from "./helpers";
import { ORIGIN, ID, BOP, store, type Visit, visit } from "./bop-page-visits";
import { SPOTIFY_LINK } from "./song-links";

describe("bopPageRoute: GET /s/<id>", () => {
  it("answers the id AAAAAAAA with a 404 saying the link doesn't exist", async () => {
    const response = await visit("AAAAAAAA", store().open);
    expect(response.status).toBe(404);
    const page = await response.text();
    expect(page).toContain("<h1>This link doesn&#39;t exist</h1>");
    expect(page).toContain("It may have been mistyped. You can make a new one in a few seconds.");
  });

  it("shows the bop page for a bop that exists, listening for nothing when no look runs", async () => {
    const response = await visit(ID, store().open);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    const page = await response.text();
    expect(page).toContain('<h1 class="title">Never Gonna Give You Up</h1>');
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
    expect(await response.text()).toContain('<h1 class="title">Never Gonna Give You Up</h1>');
  });
});

describe("bopPageRoute: a bop page while a look runs", () => {
  it("tells the page where to listen while a look runs", async () => {
    const page = await (await visit(ID, store(true).open)).text();
    expect(bodyData(page)).toEqual({
      "saved-music-app": "",
      live: `/api/v1/bop-pages/${ID}/live`,
      links: `/api/v1/bop-pages/${ID}/links`,
      "auto-open": "",
      "open-in-before": "Open in ",
      "open-in-after": "",
    });
  });

  it("gives the page's script the words around a music app's name for a real link it swaps in, in the reader's language", async () => {
    const page = await (
      await visit(ID, store(true).open, { headers: { "Accept-Language": "de-DE,de;q=0.9,en;q=0.8" } })
    ).text();
    expect(bodyData(page)).toMatchObject({ "open-in-before": "In ", "open-in-after": " öffnen" });
  });

  it("names the Saved music app the page Auto-opens if its real link arrives while a look runs", async () => {
    const waits = await visit(ID, store(true).open, { headers: { Cookie: "saved-music-app=tidal" } });
    expect(waits.status).toBe(200);
    expect(bodyData(await waits.text())).toMatchObject({ "saved-music-app": "tidal", "auto-open": "tidal" });
    const shown = await visit(ID, store(true).open, { query: "?show=1", headers: { Cookie: "saved-music-app=tidal" } });
    expect(bodyData(await shown.text())).toMatchObject({ "saved-music-app": "tidal", "auto-open": "" });
  });
});

describe("liveRoute: GET /s/<id>/live", () => {
  it("hands a well-formed id's socket to the bop's object, and refuses any other", async () => {
    const asked: string[] = [];
    const connect = (id: string) => {
      asked.push(id);
      return Promise.resolve(new Response(null, { status: 204 }));
    };
    const request = new Request(`${ORIGIN}/s/x/live`, { headers: { Upgrade: "websocket" } });
    expect((await liveRoute(request, "nope", connect)).status).toBe(404);
    expect((await liveRoute(request, ID, connect)).status).toBe(204);
    expect(asked).toEqual([ID]);
  });
});

const findBop = (id: string) => Promise.resolve(id === ID ? BOP : null);

describe("linksRoute: GET /s/<id>/links", () => {
  it("gives the bop's real links, not its search links", async () => {
    const response = await linksRoute(ID, findBop);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual<LinksAnswer>({ links: [{ musicApp: "spotify", url: SPOTIFY_LINK }] });
  });

  it("answers 404 for an unknown or malformed id", async () => {
    expect((await linksRoute("AAAAAAAA", findBop)).status).toBe(404);
    expect((await linksRoute("nope", () => Promise.resolve(BOP))).status).toBe(404);
  });
});
