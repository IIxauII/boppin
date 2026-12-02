import { describe, expect, it } from "vitest";
import { linksRoute, liveRoute, bopPageRoute } from "../src/bop-page-route";
import { searchLink } from "../src/music-apps/music-app-links";
import type { MusicAppId } from "@boppin/catalog";
import type { Bop, LinksAnswer } from "@boppin/bop";

const ORIGIN = "https://boppin.test";
const ID = "Ab3dE9xZ";
const SPOTIFY_TRACK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
const BOP: Bop = {
  recording: { id: ID, isrc: null, title: "Never Gonna Give You Up", artist: "Rick Astley", album: null, durationMs: null, artworkUrl: null, createdAt: 1, checkedAt: 1 },
  links: [
    { musicApp: "spotify", trackId: "4uLU6hMCjMI75M1A2tKUQC", url: SPOTIFY_TRACK, match: "source" },
    { musicApp: "tidal", trackId: null, url: "https://tidal.com/search?q=never", match: "search" },
  ],
};

const EVERY_MUSIC_APP: readonly MusicAppId[] = ["spotify", "apple", "deezer", "youtube", "tidal", "amazon", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"];
/** A link for every music app, stored in the Catalog's own order. */
const FULL_BOP: Bop = { ...BOP, links: EVERY_MUSIC_APP.map((musicApp) => BOP.links.find((link) => link.musicApp === musicApp) ?? searchLink(musicApp, BOP.recording)) };

function store(looking = false, bop: Bop = BOP) {
  const asked: Array<{ id: string; byPerson: boolean }> = [];
  return { asked, open: async (id: string, byPerson: boolean) => (asked.push({ id, byPerson }), id === ID ? { bop, looking } : null) };
}

type Visit = RequestInit & { query?: string; country?: string | null };

function visit(id: string, open: ReturnType<typeof store>["open"], init?: Visit): Promise<Response> {
  const request = new Request(`${ORIGIN}/s/${id}${init?.query ?? ""}`, { ...init, cf: { country: init?.country } });
  return bopPageRoute(request, new URL(request.url), id, open);
}

/** The data attributes the page's script reads. */
function liveData(page: string): Record<string, string> {
  const body = /<body ([^>]*)>/.exec(page)?.[1] ?? "";
  return Object.fromEntries([...body.matchAll(/data-([\w-]+)="([^"]*)"/g)].map((match) => [match[1], match[2]]));
}

/** A bop page's music apps top to bottom: the buttons that show, and the ones behind "More apps". */
function musicApps(page: string): { shown: string[]; more: string[] } {
  const ids = (part: string) => [...part.matchAll(/<a class="music-app [^>]*data-music-app="(\w+)"/g)].map((match) => match[1] ?? "");
  const [shown = "", more = ""] = page.split("<details");
  return { shown: ids(shown), more: ids(more) };
}

/** One music app's button on a bop page, from its opening tag to its closing one. */
function musicAppRow(page: string, musicApp: MusicAppId): string {
  return new RegExp(`<a class="music-app [^>]*data-music-app="${musicApp}".*?</a>`, "s").exec(page)?.[0] ?? "";
}

async function musicAppsFor(init: Visit, bop: Bop = FULL_BOP): Promise<{ shown: string[]; more: string[] }> {
  const response = await visit(ID, store(false, bop).open, { query: "?show=1", ...init });
  expect(response.status).toBe(200);
  return musicApps(await response.text());
}

describe("bopPageRoute: the music apps of a bop page", () => {
  it("orders them by the reader's country, five showing and the rest behind \"More apps\"", async () => {
    expect(await musicAppsFor({ country: "DE" })).toEqual({ shown: ["spotify", "youtube", "amazon", "apple", "deezer"], more: ["tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"] });
    expect(await musicAppsFor({ country: "FR" })).toEqual({ shown: ["spotify", "deezer", "youtube", "apple", "amazon"], more: ["qobuz", "tidal", "soundcloud", "audiomack", "bandcamp", "qqmusic"] });
    expect(await musicAppsFor({ country: "NG" })).toEqual({ shown: ["audiomack", "spotify", "apple", "youtube", "deezer"], more: ["tidal", "soundcloud", "bandcamp", "amazon", "qobuz", "qqmusic"] });
    expect(await musicAppsFor({ country: "KE" })).toEqual({ shown: ["spotify", "audiomack", "apple", "youtube", "deezer"], more: ["soundcloud", "bandcamp", "amazon", "tidal", "qobuz", "qqmusic"] });
  });

  it("shows QQ Music first in mainland China, the one country it plays in, and the music apps that don't play there last", async () => {
    expect(await musicAppsFor({ country: "CN" })).toEqual({ shown: ["qqmusic", "apple", "soundcloud", "audiomack", "bandcamp"], more: ["spotify", "youtube", "amazon", "deezer", "tidal", "qobuz"] });
    expect(await musicAppsFor({ country: "HK" })).toEqual({ shown: ["spotify", "youtube", "apple", "tidal", "soundcloud"], more: ["audiomack", "bandcamp", "amazon", "deezer", "qobuz", "qqmusic"] });
  });

  it.each([undefined, null, "XX", "T1", "de", "Germany"])("gives the default order to a visit with the country %s", async (country) => {
    expect(await musicAppsFor({ country })).toEqual({ shown: ["spotify", "youtube", "apple", "amazon", "deezer"], more: ["tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"] });
  });

  it("puts the music apps that don't play in the reader's country after the ones that do, looking the same", async () => {
    // South Korea: no Amazon Music, Deezer, Tidal or Qobuz.
    const response = await visit(ID, store(false, FULL_BOP).open, { country: "KR" });
    const page = await response.text();
    expect(musicApps(page)).toEqual({ shown: ["youtube", "spotify", "apple", "soundcloud", "audiomack"], more: ["bandcamp", "amazon", "deezer", "tidal", "qobuz", "qqmusic"] });
    const classes = [...page.matchAll(/<a class="music-app music-app-(\w+)([^"]*)"/g)].map((match) => match[2]);
    expect(new Set(classes)).toEqual(new Set(["", " is-search"]));
    expect(page).not.toMatch(/Not in|South Korea/);
  });

  it("has no \"More apps\" for five music apps or fewer", async () => {
    const five: Bop = { ...FULL_BOP, links: FULL_BOP.links.slice(0, 5) };
    const page = await (await visit(ID, store(false, five).open, { country: "DE" })).text();
    expect(musicApps(page)).toEqual({ shown: ["spotify", "youtube", "apple", "deezer", "tidal"], more: [] });
    expect(page).not.toContain("<summary");
  });

  it("says how many music apps are behind \"More apps\"", async () => {
    const page = await (await visit(ID, store(false, FULL_BOP).open, { country: "DE" })).text();
    expect(page).toMatch(/<summary>.*More apps<span class="count">6<\/span>.*<\/summary>/s);
  });

  it("shows the marks of the music apps behind \"More apps\" on it, but never TIDAL's, whose diamond mustn't be overlapped", async () => {
    const stack = async (country: string) => {
      const page = await (await visit(ID, store(false, FULL_BOP).open, { query: "?show=1", country })).text();
      const marks = /<span class="stack">(.*?)<\/span>More apps/s.exec(page)?.[1] ?? "";
      return [...marks.matchAll(/<span class="music-app-(\w+)"><svg /g)].map((match) => match[1]);
    };
    expect(await stack("DE")).toEqual(["soundcloud", "qobuz", "audiomack", "bandcamp"]);
    expect(await stack("KE")).toEqual(["soundcloud", "bandcamp", "amazon", "qobuz"]);
  });

  it("puts the Saved music app first whatever the country, tagged \"Saved\"", async () => {
    const response = await visit(ID, store(false, FULL_BOP).open, { country: "DE", headers: { Cookie: "saved-music-app=tidal" } });
    const page = await response.text();
    expect(musicApps(page)).toEqual({ shown: ["tidal", "spotify", "youtube", "amazon", "apple"], more: ["deezer", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"] });
    expect(page.match(/<span class="tag">Saved<\/span>/g)).toHaveLength(1);
    expect(page).toMatch(/data-music-app="tidal"[^>]*>.*?Tidal.*?<span class="tag">Saved<\/span>.*?data-music-app="spotify"/s);
  });

  it("shows TIDAL's diamond and the name \"Tidal\" on the Tidal row, like any other music app: \"Tidal search\" or \"Open in Tidal\"", async () => {
    const realTidal: Bop = { ...BOP, links: [...BOP.links.filter((link) => link.musicApp !== "tidal"), { musicApp: "tidal", trackId: "1582390", url: "https://tidal.com/track/1582390", match: "isrc" }] };
    const rows = await Promise.all([BOP, realTidal].map(async (bop) => musicAppRow(await (await visit(ID, store(false, bop).open, { query: "?show=1" })).text(), "tidal")));
    for (const row of rows) expect(row).toMatch(/^<a [^>]*><svg class="ic" viewBox="0 0 24 24" [^>]*fill="currentColor" aria-hidden="true"[^>]*><path d="M12 4l-4 4/);
    expect(rows[0]).toContain('<span class="name">Tidal<span class="sr-only"> search</span></span>');
    expect(rows[1]).toContain('<span class="name"><span class="sr-only">Open in </span>Tidal</span>');
  });

  it("gives a Preview bot the default order and no \"Saved\" tag, whatever cookie and country its request carries", async () => {
    const page = await (await visit(ID, store(false, FULL_BOP).open, { country: "FR", headers: { Cookie: "saved-music-app=tidal", "User-Agent": "Slackbot-LinkExpanding 1.0" } })).text();
    expect(musicApps(page)).toEqual({ shown: ["spotify", "youtube", "apple", "amazon", "deezer"], more: ["tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"] });
    expect(page).not.toContain("Saved");
    expect(page).toContain('<meta property="og:title" content="Never Gonna Give You Up – Rick Astley">');
  });

  it("sends the page private and unstored", async () => {
    const response = await visit(ID, store(false, FULL_BOP).open, { country: "DE" });
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });
});

describe("bopPageRoute: GET /s/<id>", () => {
  it("asks the bop store only for a well-formed id, and only once", async () => {
    const { open, asked } = store();
    for (const id of ["", "nope", "%3Cscript%3E", "Ab3dE9xZ0", "Ab3dE9x-"]) await visit(id, open);
    expect(asked).toEqual([]);
    await visit(ID, open);
    await visit("AAAAAAAA", open);
    expect(asked.map((one) => one.id)).toEqual([ID, "AAAAAAAA"]);
  });

  it("opens the bop as a person's opening, and a Preview bot's as not", async () => {
    const { open, asked } = store();
    await visit(ID, open);
    await visit(ID, open, { headers: { "User-Agent": "Slackbot-LinkExpanding 1.0" } });
    expect(asked.map((one) => one.byPerson)).toEqual([true, false]);
  });

  it.each(["AAAAAAAA", "nope", "%3Cscript%3E"])("answers the id %s with a 404 saying the link doesn't exist", async (id) => {
    const response = await visit(id, store().open);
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
    expect(liveData(page)).toEqual({ "saved-music-app": "" });
  });

  it("tells the page where to listen while a look runs", async () => {
    const page = await (await visit(ID, store(true).open)).text();
    expect(liveData(page)).toEqual({ "saved-music-app": "", live: `/api/v1/bop-pages/${ID}/live`, links: `/api/v1/bop-pages/${ID}/links`, "auto-open": "", "open-in-before": "Open in ", "open-in-after": "" });
  });

  it("gives the page's script the words around a music app's name for a real link it swaps in, in the reader's language", async () => {
    const page = await (await visit(ID, store(true).open, { headers: { "Accept-Language": "de-DE,de;q=0.9,en;q=0.8" } })).text();
    expect(liveData(page)).toMatchObject({ "open-in-before": "In ", "open-in-after": " öffnen" });
  });

  it("names the Saved music app the page Auto-opens if its real link arrives while a look runs", async () => {
    const waits = await visit(ID, store(true).open, { headers: { Cookie: "saved-music-app=tidal" } });
    expect(waits.status).toBe(200);
    expect(liveData(await waits.text())).toMatchObject({ "saved-music-app": "tidal", "auto-open": "tidal" });
    const shown = await visit(ID, store(true).open, { query: "?show=1", headers: { Cookie: "saved-music-app=tidal" } });
    expect(liveData(await shown.text())).toMatchObject({ "saved-music-app": "tidal", "auto-open": "" });
  });

  it("saves the music app named by ?music-app= and comes back to the page, which confirms it", async () => {
    const response = await visit(ID, store().open, { query: "?music-app=tidal" });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(`/s/${ID}?show=1&saved=tidal`);
    expect(response.headers.get("Set-Cookie")).toBe("saved-music-app=tidal; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax");
  });

  it("Auto-opens the Saved music app's real link, even while a look runs", async () => {
    for (const looking of [false, true]) {
      const response = await visit(ID, store(looking).open, { headers: { Cookie: "saved-music-app=spotify" } });
      expect(response.status).toBe(302);
      expect(response.headers.get("Location")).toBe(SPOTIFY_TRACK);
    }
  });

  it.each([
    ["the page is asked for with ?show=1", { query: "?show=1", headers: { Cookie: "saved-music-app=spotify" } }],
    ["a Preview bot asks", { headers: { Cookie: "saved-music-app=spotify", "User-Agent": "Slackbot-LinkExpanding 1.0" } }],
    ["the Saved music app has only a search link", { headers: { Cookie: "saved-music-app=tidal" } }],
  ])("shows the page instead of Auto-opening when %s", async (_, init) => {
    const response = await visit(ID, store().open, init);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('<h1 class="title">Never Gonna Give You Up</h1>');
  });

  it("passes on a bop store that fails, for the router's 500", async () => {
    const broken = new Error("D1 is down");
    await expect(visit(ID, () => Promise.reject(broken))).rejects.toBe(broken);
  });
});

describe("liveRoute: GET /s/<id>/live", () => {
  it("hands a well-formed id's socket to the bop's object, and refuses any other", async () => {
    const asked: string[] = [];
    const connect = async (id: string) => (asked.push(id), new Response(null, { status: 204 }));
    const request = new Request(`${ORIGIN}/s/x/live`, { headers: { Upgrade: "websocket" } });
    expect((await liveRoute(request, "nope", connect)).status).toBe(404);
    expect((await liveRoute(request, ID, connect)).status).toBe(204);
    expect(asked).toEqual([ID]);
  });
});

describe("linksRoute: GET /s/<id>/links", () => {
  it("gives the bop's real links, not its search links", async () => {
    const response = await linksRoute(ID, async (id) => (id === ID ? BOP : null));
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual<LinksAnswer>({ links: [{ musicApp: "spotify", url: SPOTIFY_TRACK }] });
  });

  it("answers 404 for an unknown or malformed id", async () => {
    const find = async () => null;
    expect((await linksRoute("AAAAAAAA", find)).status).toBe(404);
    expect((await linksRoute("nope", async () => BOP)).status).toBe(404);
  });
});
