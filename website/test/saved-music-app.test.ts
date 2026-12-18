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
import {
  ID,
  SAVE_COOKIE,
  CLEARED_COOKIE,
  BOP,
  request,
  outcome,
  show,
  go,
  type Who,
  type Outcome,
  type Row,
} from "./reader";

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

const PICKS: Row[] = [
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
];

const STOPS: Row[] = [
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
];

describe("changeDecision: /change", () => {
  it.each([...PICKS, ...STOPS])("%s", (_name, cookie, who, query, expected) => {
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

// What a person is asked is next-time.json's, which rule-cases/catalog.test.ts runs.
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

  // Which saved music app counts is saved-music-app-listed.json's, which rule-cases/catalog.test.ts runs.
  it("treats the old svc cookie as no Saved music app", () => {
    expect(settingsView("svc=spotify").savedMusicApp).toBeNull();
  });
});
