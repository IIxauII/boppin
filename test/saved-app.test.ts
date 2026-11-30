import { describe, expect, it } from "vitest";
import { arrivalUrl, changeDecision, landingDecision, shareDecision, shownUrl, type ShareView } from "../src/saved-app";
import type { Bop } from "../src/types";

const ORIGIN = "https://boppin.test";
const ID = "Ab3dE9xZ";
const PERSON = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const BOT = "WhatsApp/2.23.20.0 A";
const SAVE_COOKIE = (app: string) => `app=${app}; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax`;
const CLEARED_COOKIE = "app=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax";

const DEEZER_TRACK = "https://www.deezer.com/track/14408104";

/** Deezer has a real track link, Tidal only a search link, and Apple Music no link at all. */
const BOP: Bop = {
  recording: { id: ID, isrc: null, title: "Never Gonna Give You Up", artist: "Rick Astley", album: null, durationMs: null, artworkUrl: null, createdAt: 1, checkedAt: 1 },
  links: [
    { provider: "spotify", providerId: "4uLU6hMCjMI75M1A2tKUQC", url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", match: "source" },
    { provider: "deezer", providerId: "14408104", url: DEEZER_TRACK, match: "isrc" },
    { provider: "tidal", providerId: null, url: "https://tidal.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up", match: "search" },
  ],
};

type Who = "person" | "bot";

function request(path: string, cookie: string | null, who: Who): { request: Request; url: URL } {
  const headers: Record<string, string> = { "User-Agent": who === "bot" ? BOT : PERSON };
  if (cookie !== null) headers.Cookie = cookie;
  const request = new Request(`${ORIGIN}${path}`, { headers });
  return { request, url: new URL(request.url) };
}

/** Flattened so a table row can state it. */
type Outcome =
  | { redirect: string; setCookie: string | null }
  | { show: { current: string | null; notice: string | null } };

function noticeLabel(notice: { kind: string; app: string } | null): string | null {
  return notice === null ? null : `${notice.kind} ${notice.app}`;
}

function outcome(decision: Response | { current: string | null; notice: { kind: string; app: string } | null }): Outcome {
  if (decision instanceof Response) {
    expect(decision.status).toBe(302);
    expect(decision.headers.get("Cache-Control")).toBe("private, no-store");
    return { redirect: decision.headers.get("Location") ?? "", setCookie: decision.headers.get("Set-Cookie") };
  }
  return { show: { current: decision.current, notice: noticeLabel(decision.notice) } };
}

const show = (current: string | null, notice: string | null = null): Outcome => ({ show: { current, notice } });
const go = (redirect: string, setCookie: string | null = null): Outcome => ({ redirect, setCookie });

describe("shareDecision: /s/:id", () => {
  it.each<[string, string | null, Who, string, Outcome]>([
    ["no app, a person: the page", null, "person", "", show(null)],
    ["no app, a Preview bot: the page", null, "bot", "", show(null)],
    ["no app, a person saves Deezer: saved and back to the page", null, "person", "?app=deezer", go(`/s/${ID}?show=1&saved=deezer`, SAVE_COOKIE("deezer"))],
    ["no app, a person saves an App with only a search link: saved too", null, "person", "?app=tidal", go(`/s/${ID}?show=1&saved=tidal`, SAVE_COOKIE("tidal"))],
    ["no app, a Preview bot never saves", null, "bot", "?app=deezer", show(null)],
    ["no app, an unknown App to save: the page", null, "person", "?app=napster", show(null)],
    ["no app, a stale ?saved=: no confirmation", null, "person", "?show=1&saved=deezer", show(null)],
    ["no app, just stopped: says which App stopped", null, "person", "?stopped=deezer", show(null, "stopped deezer")],
    ["no app, an unknown stopped App: no notice", null, "person", "?stopped=napster", show(null)],
    ["no app, a Preview bot after stopping: still says so", null, "bot", "?stopped=deezer", show(null, "stopped deezer")],

    ["Deezer saved, real link: Auto-open", "app=deezer", "person", "", go(DEEZER_TRACK)],
    ["Deezer saved among other cookies: Auto-open", "theme=dark; app=deezer; other=1", "person", "", go(DEEZER_TRACK)],
    ["Deezer saved, real link, ?show=1: the page says it opens here", "app=deezer", "person", "?show=1", show("deezer", "opens-here deezer")],
    ["Deezer saved, a Preview bot: the page, as if nothing were saved", "app=deezer", "bot", "", show(null)],
    ["Deezer saved, a Preview bot with ?show=1: the page, as if nothing were saved", "app=deezer", "bot", "?show=1", show(null)],
    ["Deezer just saved: confirms with Undo", "app=deezer", "person", "?show=1&saved=deezer", show("deezer", "saved deezer")],
    ["Deezer saved, ?saved= names another App: no confirmation", "app=deezer", "person", "?show=1&saved=spotify", show("deezer", "opens-here deezer")],
    ["Deezer saved, ?saved= names an unknown App: no confirmation", "app=deezer", "person", "?show=1&saved=napster", show("deezer", "opens-here deezer")],
    ["Deezer saved, a person saves Spotify: saved and back", "app=deezer", "person", "?app=spotify", go(`/s/${ID}?show=1&saved=spotify`, SAVE_COOKIE("spotify"))],
    ["Deezer saved, an unknown App to save: Auto-open", "app=deezer", "person", "?app=napster", go(DEEZER_TRACK)],
    ["Deezer saved, a Preview bot saving Spotify: the page, nothing saved", "app=deezer", "bot", "?app=spotify", show(null)],

    ["Tidal saved, search link: the page, with no notice", "app=tidal", "person", "", show("tidal")],
    ["Tidal saved, search link, ?show=1: the same", "app=tidal", "person", "?show=1", show("tidal")],
    ["Tidal just saved: confirms with Undo", "app=tidal", "person", "?show=1&saved=tidal", show("tidal", "saved tidal")],
    ["Tidal saved, a Preview bot: the page, as if nothing were saved", "app=tidal", "bot", "", show(null)],
    ["Tidal saved, a person saves Deezer: saved and back", "app=tidal", "person", "?app=deezer", go(`/s/${ID}?show=1&saved=deezer`, SAVE_COOKIE("deezer"))],
    ["Tidal saved, ?stopped= names another App: says that one stopped", "app=tidal", "person", "?stopped=deezer", show("tidal", "stopped deezer")],

    ["Apple Music saved, no link: the page, with no notice", "app=apple", "person", "", show("apple")],
    ["Apple Music saved, no link, ?show=1: the same", "app=apple", "person", "?show=1", show("apple")],
    ["Apple Music just saved: confirms with Undo", "app=apple", "person", "?show=1&saved=apple", show("apple", "saved apple")],
    ["Apple Music saved, a Preview bot: the page, as if nothing were saved", "app=apple", "bot", "", show(null)],

    ["unknown app saved: the page, as if nothing were saved", "app=napster", "person", "", show(null)],
    ["unknown app saved, a Preview bot: the page", "app=napster", "bot", "", show(null)],
    ["empty app cookie: the page", "app=", "person", "", show(null)],
    ["unknown app saved, a person saves Deezer: saved and back", "app=napster", "person", "?app=deezer", go(`/s/${ID}?show=1&saved=deezer`, SAVE_COOKIE("deezer"))],
    ["the old svc cookie is ignored: the page, no Auto-open", "svc=deezer", "person", "", show(null)],
    ["the old svc cookie is ignored with ?show=1 too", "svc=deezer", "person", "?show=1", show(null)],
    ["the old ?svc= parameter saves nothing", "app=deezer", "person", "?svc=spotify", go(DEEZER_TRACK)],
  ])("%s", (_name, cookie, who, query, expected) => {
    const { request: req, url } = request(`/s/${ID}${query}`, cookie, who);
    expect(outcome(shareDecision(req, url, BOP))).toEqual(expected);
  });

  it("gives the Undo link with the confirmation", () => {
    const { request: req, url } = request(`/s/${ID}?show=1&saved=deezer`, "app=deezer", "person");
    expect((shareDecision(req, url, BOP) as ShareView).notice).toEqual({ kind: "saved", app: "deezer", undoUrl: `/change?id=${ID}` });
  });

  it("offers Stop auto-opening only when the page shows a Saved app", () => {
    const view = (cookie: string | null, who: Who) => {
      const { request: req, url } = request(`/s/${ID}?show=1`, cookie, who);
      return shareDecision(req, url, BOP) as ShareView;
    };
    expect(view("app=deezer", "person").stopUrl).toBe(`/change?id=${ID}`);
    expect(view(null, "person").stopUrl).toBeNull();
    expect(view("app=deezer", "bot").stopUrl).toBeNull();
  });

  it("gives each App's save link for the bar", () => {
    const { request: req, url } = request(`/s/${ID}`, null, "person");
    const view = shareDecision(req, url, BOP) as ShareView;
    expect(view.saveUrl("deezer")).toBe(`/s/${ID}?app=deezer`);
    expect(view.saveUrl("youtube")).toBe(`/s/${ID}?app=youtube`);
  });

  it.each<[string, string | null, Who, string, string | null]>([
    ["a Saved app with only a search link: waits for its real link", "app=tidal", "person", "", "tidal"],
    ["a Saved app with no link at all: waits too", "app=apple", "person", "", "apple"],
    ["?show=1: never Auto-opens, so waits for nothing", "app=tidal", "person", "?show=1", null],
    ["a Preview bot: waits for nothing", "app=tidal", "bot", "", null],
    ["no Saved app: waits for nothing", null, "person", "", null],
  ])("Auto-open on the page, %s", (_name, cookie, who, query, autoOpen) => {
    const { request: req, url } = request(`/s/${ID}${query}`, cookie, who);
    expect((shareDecision(req, url, BOP) as ShareView).autoOpen).toBe(autoOpen);
  });
});

describe("arrivalUrl: where a paste lands", () => {
  const view = (cookie: string | null, who: Who, path = arrivalUrl(ID)) => {
    const { request: req, url } = request(path, cookie, who);
    return shareDecision(req, url, BOP);
  };

  it("is the bop's share page with the marker", () => {
    expect(arrivalUrl(ID)).toBe(`/s/${ID}?made=1`);
  });

  it.each<[string, string | null, Outcome]>([
    ["Deezer saved, real link: the page, not Auto-open, saying it opens here", "app=deezer", show("deezer", "opens-here deezer")],
    ["Tidal saved, search link: the page", "app=tidal", show("tidal")],
    ["no app: the page", null, show(null)],
  ])("%s", (_name, cookie, expected) => {
    expect(outcome(view(cookie, "person"))).toEqual(expected);
  });

  it("never Auto-opens on the page either, when the Saved app's real link arrives", () => {
    expect((view("app=tidal", "person") as ShareView).autoOpen).toBeNull();
  });

  it("marks the Maker, and gives the plain short link for the address bar", () => {
    for (const cookie of [null, "app=deezer"]) expect((view(cookie, "person") as ShareView).maker).toEqual({ address: `/s/${ID}` });
  });

  it("marks nobody else: not a Receiver, not one who asked to see the page, not a Preview bot", () => {
    expect((view(null, "person", `/s/${ID}`) as ShareView).maker).toBeNull();
    expect((view("app=deezer", "person", `/s/${ID}?show=1`) as ShareView).maker).toBeNull();
    expect(outcome(view("app=deezer", "bot"))).toEqual(show(null));
    expect((view("app=deezer", "bot") as ShareView).maker).toBeNull();
  });
});

describe("shownUrl: the share page held back from Auto-open", () => {
  it("shows the page even where the Saved app has a real link, and marks no Maker", () => {
    expect(shownUrl(ID)).toBe(`/s/${ID}?show=1`);
    const { request: req, url } = request(shownUrl(ID), "app=deezer", "person");
    const view = shareDecision(req, url, BOP);
    expect(outcome(view)).toEqual(show("deezer", "opens-here deezer"));
    expect((view as ShareView).maker).toBeNull();
  });
});

describe("changeDecision: /change", () => {
  it.each<[string, string | null, Who, string, Outcome]>([
    ["Spotify saved, switch to Apple Music: saved and the landing page confirms", "app=spotify", "person", "?app=apple", go("/?switched=apple", SAVE_COOKIE("apple"))],
    ["Spotify saved, switch to an unknown App: nothing changes", "app=spotify", "person", "?app=napster", go("/")],
    ["Spotify saved, a Preview bot switching: nothing changes", "app=spotify", "bot", "?app=apple", go("/")],
    ["no app, switch to Apple Music: nothing saved, a first App is saved only from a share page", null, "person", "?app=apple", go("/")],
    ["unknown app saved, switch to Apple Music: nothing saved", "app=napster", "person", "?app=apple", go("/")],
    ["the old svc cookie, switch to Apple Music: nothing saved", "svc=spotify", "person", "?app=apple", go("/")],

    ["Deezer saved, stop from a share page: cleared, back to it naming Deezer", "app=deezer", "person", `?id=${ID}`, go(`/s/${ID}?stopped=deezer`, CLEARED_COOKIE)],
    ["no app, stop from a share page: cleared, back to it naming nothing", null, "person", `?id=${ID}`, go(`/s/${ID}`, CLEARED_COOKIE)],
    ["Tidal saved, Ask each time: cleared, landing page naming Tidal", "app=tidal", "person", "", go("/?stopped=tidal", CLEARED_COOKIE)],
    ["no app, Ask each time: cleared, landing page", null, "person", "", go("/", CLEARED_COOKIE)],
    ["Deezer saved, a malformed id: cleared, landing page", "app=deezer", "person", "?id=//evil.example", go("/?stopped=deezer", CLEARED_COOKIE)],
    ["unknown app saved, stop: cleared, naming nothing", "app=napster", "person", `?id=${ID}`, go(`/s/${ID}`, CLEARED_COOKIE)],
    ["the old svc cookie, stop: names nothing", "svc=deezer", "person", `?id=${ID}`, go(`/s/${ID}`, CLEARED_COOKIE)],
  ])("%s", (_name, cookie, who, query, expected) => {
    const { request: req, url } = request(`/change${query}`, cookie, who);
    expect(outcome(changeDecision(req, url))).toEqual(expected);
  });
});

describe("landingDecision: /", () => {
  it.each<[string, string | null, Who, string, Outcome]>([
    ["no app: nothing to show", null, "person", "", show(null)],
    ["Spotify saved: shown in the footer", "app=spotify", "person", "", show("spotify")],
    ["Spotify saved, a Preview bot: the landing page never auto-opens, so it shows it too", "app=spotify", "bot", "", show("spotify")],
    ["unknown app saved: nothing", "app=napster", "person", "", show(null)],
    ["the old svc cookie: nothing", "svc=spotify", "person", "", show(null)],
    ["just stopped Tidal: says so", null, "person", "?stopped=tidal", show(null, "stopped tidal")],
    ["an unknown stopped App: no notice", null, "person", "?stopped=evil", show(null)],
    ["just switched to Apple Music: confirms it", "app=apple", "person", "?switched=apple", show("apple", "switched apple")],
    ["?switched= names another App than the Saved app: no confirmation", "app=spotify", "person", "?switched=apple", show("spotify")],
    ["?switched= without a Saved app: no confirmation", null, "person", "?switched=apple", show(null)],
  ])("%s", (_name, cookie, who, query, expected) => {
    const { request: req, url } = request(`/${query}`, cookie, who);
    expect(outcome(landingDecision(req, url, "paste-box"))).toEqual(expected);
  });

  it("offers switching to every other App in catalog order, then asking each time", () => {
    const { request: req, url } = request("/", "app=spotify", "person");
    expect(landingDecision(req, url, "paste-box").changeMenu).toEqual({
      switchTo: [
        { app: "apple", url: "/change?app=apple" },
        { app: "deezer", url: "/change?app=deezer" },
        { app: "youtube", url: "/change?app=youtube" },
        { app: "tidal", url: "/change?app=tidal" },
        { app: "amazon", url: "/change?app=amazon" },
        { app: "soundcloud", url: "/change?app=soundcloud" },
        { app: "qobuz", url: "/change?app=qobuz" },
        { app: "audiomack", url: "/change?app=audiomack" },
        { app: "qqmusic", url: "/change?app=qqmusic" },
        { app: "bandcamp", url: "/change?app=bandcamp" },
      ],
      askEachTimeUrl: "/change",
    });
  });

  it.each<[string, string | null, Who, string, Outcome]>([
    ["just stopped Tidal: no notice", null, "person", "?stopped=tidal", show(null)],
    ["just switched to Apple Music: no notice, the footer still shows it", "app=apple", "person", "?switched=apple", show("apple")],
    ["Spotify saved: shown in the footer", "app=spotify", "person", "", show("spotify")],
  ])("while it shows a failed paste, %s", (_name, cookie, who, query, expected) => {
    const { request: req, url } = request(`/${query}`, cookie, who);
    expect(outcome(landingDecision(req, url, "paste-failed"))).toEqual(expected);
  });

  it("keeps the Change menu while it shows a failed paste", () => {
    const { request: req, url } = request("/?stopped=tidal", "app=spotify", "person");
    expect(landingDecision(req, url, "paste-failed").changeMenu).toEqual(landingDecision(req, url, "paste-box").changeMenu);
  });

  it("has no Change menu without a Saved app", () => {
    const { request: req, url } = request("/", null, "person");
    expect(landingDecision(req, url, "paste-box").changeMenu).toBeNull();
  });
});
