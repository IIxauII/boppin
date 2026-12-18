import { describe, expect, it } from "vitest";
import {
  arrivalUrl,
  changeDecision,
  bopPageDecision,
  settingsDecision,
  shownUrl,
  type BopPageView,
} from "../src/saved-music-app";
import type { Country } from "@boppin/catalog";
import type { Bop } from "@boppin/bop";
import { DEEZER_TRACK, DEEZERS_REAL_LINK, RECORDING } from "./bops";

const ORIGIN = "https://boppin.test";
const ID = RECORDING.id;
const PERSON =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const BOT = "WhatsApp/2.23.20.0 A";
const SAVE_COOKIE = (musicApp: string) =>
  `saved-music-app=${musicApp}; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax`;
const CLEARED_COOKIE = "saved-music-app=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax";

/** Deezer has a real track link, Tidal only a search link, and Apple Music no link at all. */
const BOP: Bop = {
  recording: RECORDING,
  links: [
    {
      musicApp: "spotify",
      trackId: "4uLU6hMCjMI75M1A2tKUQC",
      url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
      match: "source",
    },
    DEEZERS_REAL_LINK,
    {
      musicApp: "tidal",
      trackId: null,
      url: "https://tidal.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
      match: "search",
    },
  ],
};

type Who = "person" | "bot";

function request(path: string, cookie: string | null, who: Who): { request: Request; url: URL } {
  const headers: Record<string, string> = { "User-Agent": who === "bot" ? BOT : PERSON };
  if (cookie !== null) headers.Cookie = cookie;
  const asked = new Request(`${ORIGIN}${path}`, { headers });
  return { request: asked, url: new URL(asked.url) };
}

/** Flattened so a table row can state it. */
type Outcome =
  | { redirect: string; setCookie: string | null }
  | { show: { savedMusicApp: string | null; notice: string | null } };

function noticeLabel(notice: { kind: string; musicApp: string } | null): string | null {
  return notice === null ? null : `${notice.kind} ${notice.musicApp}`;
}

function outcome(
  decision: Response | { savedMusicApp: string | null; notice: { kind: string; musicApp: string } | null },
): Outcome {
  if (decision instanceof Response) {
    expect(decision.status).toBe(302);
    expect(decision.headers.get("Cache-Control")).toBe("private, no-store");
    return { redirect: decision.headers.get("Location") ?? "", setCookie: decision.headers.get("Set-Cookie") };
  }
  return { show: { savedMusicApp: decision.savedMusicApp, notice: noticeLabel(decision.notice) } };
}

const show = (savedMusicApp: string | null, notice: string | null = null): Outcome => ({
  show: { savedMusicApp, notice },
});
const go = (redirect: string, setCookie: string | null = null): Outcome => ({ redirect, setCookie });

describe("bopPageDecision: /s/:id", () => {
  it.each<[string, string | null, Who, string, Outcome]>([
    ["no music app, a person: the page", null, "person", "", show(null)],
    ["no music app, a Preview bot: the page", null, "bot", "", show(null)],
    [
      "no music app, a person saves Deezer: saved and back to the page",
      null,
      "person",
      "?music-app=deezer",
      go(`/s/${ID}?show=1&saved=deezer`, SAVE_COOKIE("deezer")),
    ],
    [
      "no music app, a person saves a music app with only a search link: saved too",
      null,
      "person",
      "?music-app=tidal",
      go(`/s/${ID}?show=1&saved=tidal`, SAVE_COOKIE("tidal")),
    ],
    ["no music app, a Preview bot never saves", null, "bot", "?music-app=deezer", show(null)],
    ["no music app, an unknown music app to save: the page", null, "person", "?music-app=napster", show(null)],
    ["no music app, an old ?saved=: no confirmation", null, "person", "?show=1&saved=deezer", show(null)],
    [
      "no music app, just stopped: says which music app stopped",
      null,
      "person",
      "?stopped=deezer",
      show(null, "stopped deezer"),
    ],
    ["no music app, an unknown stopped music app: no notice", null, "person", "?stopped=napster", show(null)],
    [
      "no music app, a Preview bot after stopping: still says so",
      null,
      "bot",
      "?stopped=deezer",
      show(null, "stopped deezer"),
    ],

    ["Deezer saved, real link: Auto-open", "saved-music-app=deezer", "person", "", go(DEEZER_TRACK)],
    [
      "Deezer saved among other cookies: Auto-open",
      "theme=dark; saved-music-app=deezer; other=1",
      "person",
      "",
      go(DEEZER_TRACK),
    ],
    [
      "Deezer saved, real link, ?show=1: the page says it opens here",
      "saved-music-app=deezer",
      "person",
      "?show=1",
      show("deezer", "opens-here deezer"),
    ],
    [
      "Deezer saved, a Preview bot: the page, as if nothing were saved",
      "saved-music-app=deezer",
      "bot",
      "",
      show(null),
    ],
    [
      "Deezer saved, a Preview bot with ?show=1: the page, as if nothing were saved",
      "saved-music-app=deezer",
      "bot",
      "?show=1",
      show(null),
    ],
    [
      "Deezer just saved: confirms with Undo",
      "saved-music-app=deezer",
      "person",
      "?show=1&saved=deezer",
      show("deezer", "saved deezer"),
    ],
    [
      "Deezer saved, ?saved= names another music app: no confirmation",
      "saved-music-app=deezer",
      "person",
      "?show=1&saved=spotify",
      show("deezer", "opens-here deezer"),
    ],
    [
      "Deezer saved, ?saved= names an unknown music app: no confirmation",
      "saved-music-app=deezer",
      "person",
      "?show=1&saved=napster",
      show("deezer", "opens-here deezer"),
    ],
    [
      "Deezer saved, a person saves Spotify: saved and back",
      "saved-music-app=deezer",
      "person",
      "?music-app=spotify",
      go(`/s/${ID}?show=1&saved=spotify`, SAVE_COOKIE("spotify")),
    ],
    [
      "Deezer saved, an unknown music app to save: the page, not Auto-open",
      "saved-music-app=deezer",
      "person",
      "?music-app=napster",
      show("deezer", "opens-here deezer"),
    ],
    ["Deezer saved, an empty ?show=: Auto-open", "saved-music-app=deezer", "person", "?show=", go(DEEZER_TRACK)],
    [
      "Deezer saved, an empty ?made=: Auto-open, as for a Receiver",
      "saved-music-app=deezer",
      "person",
      "?made=",
      go(DEEZER_TRACK),
    ],
    [
      "Deezer saved, a Preview bot saving Spotify: the page, nothing saved",
      "saved-music-app=deezer",
      "bot",
      "?music-app=spotify",
      show(null),
    ],

    ["Tidal saved, search link: the page, with no notice", "saved-music-app=tidal", "person", "", show("tidal")],
    ["Tidal saved, search link, ?show=1: the same", "saved-music-app=tidal", "person", "?show=1", show("tidal")],
    [
      "Tidal just saved: confirms with Undo",
      "saved-music-app=tidal",
      "person",
      "?show=1&saved=tidal",
      show("tidal", "saved tidal"),
    ],
    ["Tidal saved, a Preview bot: the page, as if nothing were saved", "saved-music-app=tidal", "bot", "", show(null)],
    [
      "Tidal saved, a person saves Deezer: saved and back",
      "saved-music-app=tidal",
      "person",
      "?music-app=deezer",
      go(`/s/${ID}?show=1&saved=deezer`, SAVE_COOKIE("deezer")),
    ],
    [
      "Tidal saved, ?stopped= names another music app: says that one stopped",
      "saved-music-app=tidal",
      "person",
      "?stopped=deezer",
      show("tidal", "stopped deezer"),
    ],

    ["Apple Music saved, no link: the page, with no notice", "saved-music-app=apple", "person", "", show("apple")],
    ["Apple Music saved, no link, ?show=1: the same", "saved-music-app=apple", "person", "?show=1", show("apple")],
    [
      "Apple Music just saved: confirms with Undo",
      "saved-music-app=apple",
      "person",
      "?show=1&saved=apple",
      show("apple", "saved apple"),
    ],
    [
      "Apple Music saved, a Preview bot: the page, as if nothing were saved",
      "saved-music-app=apple",
      "bot",
      "",
      show(null),
    ],

    ["unknown music app saved, a Preview bot: the page", "saved-music-app=napster", "bot", "", show(null)],
    ["empty saved-music-app cookie: the page", "saved-music-app=", "person", "", show(null)],
    [
      "unknown music app saved, a person saves Deezer: saved and back",
      "saved-music-app=napster",
      "person",
      "?music-app=deezer",
      go(`/s/${ID}?show=1&saved=deezer`, SAVE_COOKIE("deezer")),
    ],
    ["the old svc cookie is ignored: the page, no Auto-open", "svc=deezer", "person", "", show(null)],
    ["the old svc cookie is ignored with ?show=1 too", "svc=deezer", "person", "?show=1", show(null)],
    ["the old ?svc= parameter saves nothing", "saved-music-app=deezer", "person", "?svc=spotify", go(DEEZER_TRACK)],
  ])("%s", (_name, cookie, who, query, expected) => {
    const { request: req, url } = request(`/s/${ID}${query}`, cookie, who);
    expect(outcome(bopPageDecision(req, url, BOP))).toEqual(expected);
  });

  it("gives the Undo link with the confirmation", () => {
    const { request: req, url } = request(`/s/${ID}?show=1&saved=deezer`, "saved-music-app=deezer", "person");
    expect((bopPageDecision(req, url, BOP) as BopPageView).notice).toEqual({
      kind: "saved",
      musicApp: "deezer",
      undoUrl: `/change?id=${ID}`,
    });
  });

  it("offers Stop auto-opening only when the page shows a Saved music app", () => {
    const view = (cookie: string | null, who: Who) => {
      const { request: req, url } = request(`/s/${ID}?show=1`, cookie, who);
      return bopPageDecision(req, url, BOP) as BopPageView;
    };
    expect(view("saved-music-app=deezer", "person").stopUrl).toBe(`/change?id=${ID}`);
    expect(view(null, "person").stopUrl).toBeNull();
    expect(view("saved-music-app=deezer", "bot").stopUrl).toBeNull();
  });

  it("gives each music app's save link for the bar", () => {
    const { request: req, url } = request(`/s/${ID}`, null, "person");
    const view = bopPageDecision(req, url, BOP) as BopPageView;
    expect(view.saveUrl("deezer")).toBe(`/s/${ID}?music-app=deezer`);
    expect(view.saveUrl("youtube")).toBe(`/s/${ID}?music-app=youtube`);
  });

  it.each<[string, string | null, Who, string, string | null]>([
    [
      "a Saved music app with only a search link: waits for its real link",
      "saved-music-app=tidal",
      "person",
      "",
      "tidal",
    ],
    ["a Saved music app with no link at all: waits too", "saved-music-app=apple", "person", "", "apple"],
    ["?show=1: never Auto-opens, so waits for nothing", "saved-music-app=tidal", "person", "?show=1", null],
    ["a Preview bot: waits for nothing", "saved-music-app=tidal", "bot", "", null],
    ["no Saved music app: waits for nothing", null, "person", "", null],
  ])("Auto-open on the page, %s", (_name, cookie, who, query, autoOpen) => {
    const { request: req, url } = request(`/s/${ID}${query}`, cookie, who);
    expect((bopPageDecision(req, url, BOP) as BopPageView).autoOpen).toBe(autoOpen);
  });
});

const arrivalView = (cookie: string | null, who: Who, path = arrivalUrl(ID)) => {
  const { request: req, url } = request(path, cookie, who);
  return bopPageDecision(req, url, BOP);
};

describe("arrivalUrl: where a paste lands", () => {
  it("is the bop's bop page with the marker", () => {
    expect(arrivalUrl(ID)).toBe(`/s/${ID}?made=1`);
  });

  it.each<[string, string | null, Outcome]>([
    [
      "Deezer saved, real link: the page, not Auto-open, saying it opens here",
      "saved-music-app=deezer",
      show("deezer", "opens-here deezer"),
    ],
    ["Tidal saved, search link: the page", "saved-music-app=tidal", show("tidal")],
    ["no music app: the page", null, show(null)],
  ])("%s", (_name, cookie, expected) => {
    expect(outcome(arrivalView(cookie, "person"))).toEqual(expected);
  });

  it("never Auto-opens on the page either, when the Saved music app's real link arrives", () => {
    expect((arrivalView("saved-music-app=tidal", "person") as BopPageView).autoOpen).toBeNull();
  });

  it("marks the Maker, and gives the plain short link for the address bar", () => {
    for (const cookie of [null, "saved-music-app=deezer"])
      expect((arrivalView(cookie, "person") as BopPageView).maker).toEqual({ address: `/s/${ID}` });
  });

  it("marks nobody else: not a Receiver, not one who asked to see the page, not a Preview bot", () => {
    expect((arrivalView(null, "person", `/s/${ID}`) as BopPageView).maker).toBeNull();
    expect((arrivalView("saved-music-app=deezer", "person", `/s/${ID}?show=1`) as BopPageView).maker).toBeNull();
    expect(outcome(arrivalView("saved-music-app=deezer", "bot"))).toEqual(show(null));
    expect((arrivalView("saved-music-app=deezer", "bot") as BopPageView).maker).toBeNull();
  });
});

describe("shownUrl: the bop page held back from Auto-open", () => {
  it("shows the page even where the Saved music app has a real link, and marks no Maker", () => {
    expect(shownUrl(ID)).toBe(`/s/${ID}?show=1`);
    const { request: req, url } = request(shownUrl(ID), "saved-music-app=deezer", "person");
    const view = bopPageDecision(req, url, BOP);
    expect(outcome(view)).toEqual(show("deezer", "opens-here deezer"));
    expect((view as BopPageView).maker).toBeNull();
  });
});

describe("changeDecision: /change", () => {
  it.each<[string, string | null, Who, string, Outcome]>([
    [
      "Spotify saved, pick Apple Music: saved and back to Settings",
      "saved-music-app=spotify",
      "person",
      "?music-app=apple",
      go("/settings", SAVE_COOKIE("apple")),
    ],
    [
      "no music app, pick Apple Music: a first music app saved, back to Settings",
      null,
      "person",
      "?music-app=apple",
      go("/settings", SAVE_COOKIE("apple")),
    ],
    [
      "unknown music app saved, pick Apple Music: saved",
      "saved-music-app=napster",
      "person",
      "?music-app=apple",
      go("/settings", SAVE_COOKIE("apple")),
    ],
    [
      "the old svc cookie, pick Apple Music: saved",
      "svc=spotify",
      "person",
      "?music-app=apple",
      go("/settings", SAVE_COOKIE("apple")),
    ],
    [
      "Spotify saved, pick an unknown music app: nothing changes, back to Settings",
      "saved-music-app=spotify",
      "person",
      "?music-app=napster",
      go("/settings"),
    ],
    [
      "Spotify saved, a Preview bot picking: nothing changes",
      "saved-music-app=spotify",
      "bot",
      "?music-app=apple",
      go("/settings"),
    ],

    [
      "Deezer saved, stop from a bop page: cleared, back to it naming Deezer",
      "saved-music-app=deezer",
      "person",
      `?id=${ID}`,
      go(`/s/${ID}?stopped=deezer`, CLEARED_COOKIE),
    ],
    [
      "no music app, stop from a bop page: cleared, back to it naming nothing",
      null,
      "person",
      `?id=${ID}`,
      go(`/s/${ID}`, CLEARED_COOKIE),
    ],
    [
      "Tidal saved, Ask each time: cleared, back to Settings with no notice",
      "saved-music-app=tidal",
      "person",
      "",
      go("/settings", CLEARED_COOKIE),
    ],
    ["no music app, Ask each time: cleared, back to Settings", null, "person", "", go("/settings", CLEARED_COOKIE)],
    [
      "Deezer saved, a malformed id: cleared, back to Settings",
      "saved-music-app=deezer",
      "person",
      "?id=//evil.example",
      go("/settings", CLEARED_COOKIE),
    ],
    [
      "unknown music app saved, stop: cleared, naming nothing",
      "saved-music-app=napster",
      "person",
      `?id=${ID}`,
      go(`/s/${ID}`, CLEARED_COOKIE),
    ],
    ["the old svc cookie, stop: names nothing", "svc=deezer", "person", `?id=${ID}`, go(`/s/${ID}`, CLEARED_COOKIE)],
  ])("%s", (_name, cookie, who, query, expected) => {
    const { request: req, url } = request(`/change${query}`, cookie, who);
    expect(outcome(changeDecision(req, url))).toEqual(expected);
  });

  it.each<[string, string | null, Who, string | null]>([
    ["no music app: remembered in the same cookie", null, "person", SAVE_COOKIE("asked")],
    ["an unknown music app saved: remembered", "saved-music-app=napster", "person", SAVE_COOKIE("asked")],
    ["already asked: nothing to write", "saved-music-app=asked", "person", null],
    ["Deezer saved: Deezer stays saved", "saved-music-app=deezer", "person", null],
    ["a Preview bot: nothing", null, "bot", null],
  ])("the page asked its question, %s", (_name, cookie, who, setCookie) => {
    const { request: req, url } = request("/change?asked=1", cookie, who);
    const answer = changeDecision(req, url);
    expect({
      status: answer.status,
      setCookie: answer.headers.get("Set-Cookie"),
      cache: answer.headers.get("Cache-Control"),
    }).toEqual({ status: 204, setCookie, cache: "private, no-store" });
  });
});

// What a person is asked is next-time.json's, which rule-cases.test.ts runs.
describe("the page asks its question once", () => {
  it("a Preview bot: never asks", () => {
    const { request: req, url } = request(`/s/${ID}?show=1`, null, "bot");
    expect((bopPageDecision(req, url, BOP) as BopPageView).asks).toBe(false);
  });
  it("treats an asked cookie as no Saved music app", () => {
    const { request: req, url } = request(`/s/${ID}`, "saved-music-app=asked", "person");
    expect(outcome(bopPageDecision(req, url, BOP))).toEqual(show(null));
  });
});

const settingsView = (cookie: string | null, country: Country | null = null, who: Who = "person") =>
  settingsDecision(request("/settings", cookie, who).request, country);

describe("settingsDecision: /settings", () => {
  it("lists Ask each time, then every music app in the Worker's order for the reader's country, each a /change link", () => {
    expect(settingsView(null, "DE").choices.map(({ musicApp, url }) => [musicApp, url])).toEqual([
      [null, "/change"],
      ["spotify", "/change?music-app=spotify"],
      ["youtube", "/change?music-app=youtube"],
      ["amazon", "/change?music-app=amazon"],
      ["apple", "/change?music-app=apple"],
      ["deezer", "/change?music-app=deezer"],
      ["tidal", "/change?music-app=tidal"],
      ["soundcloud", "/change?music-app=soundcloud"],
      ["qobuz", "/change?music-app=qobuz"],
      ["audiomack", "/change?music-app=audiomack"],
      ["bandcamp", "/change?music-app=bandcamp"],
      ["qqmusic", "/change?music-app=qqmusic"],
    ]);
    expect(
      settingsView(null, "CN")
        .choices.map(({ musicApp }) => musicApp)
        .slice(0, 3),
    ).toEqual([null, "qqmusic", "apple"]);
  });

  it("keeps the saved music app in its place in the order, not first", () => {
    expect(settingsView("saved-music-app=qqmusic").choices.at(-1)?.musicApp).toBe("qqmusic");
  });

  // Which saved music app counts is saved-music-app-listed.json's, which rule-cases.test.ts runs.
  it("treats the old svc cookie as no Saved music app", () => {
    expect(settingsView("svc=spotify").savedMusicApp).toBeNull();
  });
});
