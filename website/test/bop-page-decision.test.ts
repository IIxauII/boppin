import { describe, expect, it } from "vitest";
import { bopPageDecision, type BopPageView } from "../src/saved-music-app";
import { DEEZER_TRACK } from "./bops";
import { ID, SAVE_COOKIE, BOP, request, outcome, show, go, type Who, type Row } from "./reader";

const NOTHING_SAVED: Row[] = [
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
];

const DEEZER_SAVED: Row[] = [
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
  ["Deezer saved, a Preview bot: the page, as if nothing were saved", "saved-music-app=deezer", "bot", "", show(null)],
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
];

const TIDAL_SAVED: Row[] = [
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
];

const APPLE_MUSIC_SAVED: Row[] = [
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
];

const OTHER_COOKIES: Row[] = [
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
];

const AUTO_OPENS: [says: string, cookie: string | null, who: Who, query: string, autoOpen: string | null][] = [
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
];

const shownView = (cookie: string | null, who: Who) => {
  const { request: req, url } = request(`/s/${ID}?show=1`, cookie, who);
  return bopPageDecision(req, url, BOP) as BopPageView;
};

describe("bopPageDecision: /s/:id", () => {
  it.each([...NOTHING_SAVED, ...DEEZER_SAVED, ...TIDAL_SAVED, ...APPLE_MUSIC_SAVED, ...OTHER_COOKIES])(
    "%s",
    (_name, cookie, who, query, expected) => {
      const { request: req, url } = request(`/s/${ID}${query}`, cookie, who);
      expect(outcome(bopPageDecision(req, url, BOP))).toEqual(expected);
    },
  );

  it("gives the Undo link with the confirmation", () => {
    const { request: req, url } = request(`/s/${ID}?show=1&saved=deezer`, "saved-music-app=deezer", "person");
    expect((bopPageDecision(req, url, BOP) as BopPageView).notice).toEqual({
      kind: "saved",
      musicApp: "deezer",
      undoUrl: `/change?id=${ID}`,
    });
  });

  it("offers Stop auto-opening only when the page shows a Saved music app", () => {
    expect(shownView("saved-music-app=deezer", "person").stopUrl).toBe(`/change?id=${ID}`);
    expect(shownView(null, "person").stopUrl).toBeNull();
    expect(shownView("saved-music-app=deezer", "bot").stopUrl).toBeNull();
  });

  it("gives each music app's save link for the bar", () => {
    const { request: req, url } = request(`/s/${ID}`, null, "person");
    const view = bopPageDecision(req, url, BOP) as BopPageView;
    expect(view.saveUrl("deezer")).toBe(`/s/${ID}?music-app=deezer`);
    expect(view.saveUrl("youtube")).toBe(`/s/${ID}?music-app=youtube`);
  });

  it.each(AUTO_OPENS)("Auto-open on the page, %s", (_name, cookie, who, query, autoOpen) => {
    const { request: req, url } = request(`/s/${ID}${query}`, cookie, who);
    expect((bopPageDecision(req, url, BOP) as BopPageView).autoOpen).toBe(autoOpen);
  });
});
