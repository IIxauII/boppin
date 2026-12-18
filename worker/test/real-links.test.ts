import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ask } from "../src/lib/http";
import { ISRC_SOURCES } from "../src/isrc-sources";
import { localLookups } from "../src/lookups";
import { appleAccess, itunesGate } from "../src/music-apps/apple";
import { tidalAccess } from "../src/music-apps/tidal";
import {
  FINDERS,
  findRealLinks,
  type AnyFinder,
  type Finder,
  type FinderPlan,
  type LinksFound,
} from "../src/real-links";
import { switchedOn } from "../src/secrets";
import { SOURCE_MUSIC_APPS } from "../src/source-music-apps";
import type { MusicAppId } from "@boppin/catalog";
import type { MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../src/types";
import deezerSearchJson from "./fixtures/deezer-search.json?raw";
import { recordedFetcher, type Recorded } from "./helpers";

const SOURCE: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 214_000,
  artworkUrl: null,
  isrc: null,
};

const NOTHING: LinksFound = { links: [], details: {}, failed: false, calls: 0 };

function finder(
  name: string,
  musicApps: MusicAppId[],
  canRun: (details: TrackMeta) => boolean = () => true,
): FinderPlan {
  return { name, musicApps, canRun };
}

function steps(answers: Record<string, Partial<LinksFound> | (() => Promise<Partial<LinksFound>>)> = {}) {
  const asked: Array<{ finder: string; details: TrackMeta }> = [];
  return {
    asked,
    findLinks: async (name: string, details: TrackMeta): Promise<LinksFound> => {
      asked.push({ finder: name, details });
      const answer = answers[name] ?? {};
      return { ...NOTHING, ...(typeof answer === "function" ? await answer() : answer) };
    },
  };
}

describe("the finder list", () => {
  it("names every finder once, in list order", () => {
    expect(FINDERS.map((finder) => finder.name)).toEqual([
      "deezer",
      "apple",
      "tidal",
      "musicbrainz",
      "youtube",
      "qqmusic",
      "bandcamp",
    ]);
  });
});

describe("the real-link scheduler", () => {
  it("asks a finder only when it covers a music app still missing a real link", async () => {
    const step = steps();
    const finders = [finder("deezer", ["deezer"]), finder("apple", ["apple"]), finder("both", ["tidal", "youtube"])];
    await findRealLinks(SOURCE, ["apple", "youtube"], step.findLinks, finders);
    expect(step.asked.map((ask) => ask.finder)).toEqual(["apple", "both"]);
  });

  const needsIsrc = finder("byIsrc", ["tidal"], (details) => details.isrc !== null);

  it("starts a finder that needs an ISRC once another finder's answer gives one, with that ISRC", async () => {
    const step = steps({ deezer: { details: { isrc: "GBARL0600786", album: "Whenever You Need Somebody" } } });
    await findRealLinks(SOURCE, ["deezer", "tidal"], step.findLinks, [needsIsrc, finder("deezer", ["deezer"])]);
    expect(step.asked).toEqual([
      { finder: "deezer", details: SOURCE },
      { finder: "byIsrc", details: { ...SOURCE, isrc: "GBARL0600786", album: "Whenever You Need Somebody" } },
    ]);
  });

  it("starts a finder that needs an ISRC at once when the details already carry one", async () => {
    let release = () => {};
    const slow = new Promise<Partial<LinksFound>>((resolve) => (release = () => resolve({})));
    const step = steps({ deezer: () => slow });
    const known = { ...SOURCE, isrc: "GBARL0600786" };
    const done = findRealLinks(known, ["deezer", "tidal"], step.findLinks, [finder("deezer", ["deezer"]), needsIsrc]);
    await Promise.resolve();
    expect(step.asked.map((ask) => ask.finder)).toEqual(["deezer", "byIsrc"]);
    release();
    await done;
  });

  it("skips a finder that can never run, without counting it as failed", async () => {
    const step = steps();
    const result = await findRealLinks(SOURCE, ["tidal"], step.findLinks, [needsIsrc]);
    expect(step.asked).toEqual([]);
    expect(result).toEqual({ links: [], details: {}, failed: false });
  });

  it("merges details in the finder list's order, whichever answer arrives first", async () => {
    let releaseFirst = () => {};
    const first = new Promise<Partial<LinksFound>>(
      (resolve) => (releaseFirst = () => resolve({ details: { album: "First's album" } })),
    );
    const step = steps({
      first: () => first,
      second: { details: { album: "Second's album", artworkUrl: "https://e-cdns-images.dzcdn.net/x.jpg" } },
    });
    const done = findRealLinks(SOURCE, ["deezer", "apple"], step.findLinks, [
      finder("first", ["deezer"]),
      finder("second", ["apple"]),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    releaseFirst();
    expect((await done).details).toEqual({
      album: "First's album",
      artworkUrl: "https://e-cdns-images.dzcdn.net/x.jpg",
    });
  });

  const deezer = (id: string, match: MusicAppLink["match"]): MusicAppLink => ({
    musicApp: "deezer",
    trackId: id,
    url: `https://www.deezer.com/track/${id}`,
    match,
  });
  const apple = (id: string): MusicAppLink => ({
    musicApp: "apple",
    trackId: id,
    url: `https://music.apple.com/de/song/${id}`,
    match: "fuzzy",
  });

  it("keeps the stronger of two links for one music app, and the earlier finder's on a tie", async () => {
    const finders = [finder("a", ["deezer", "apple"]), finder("b", ["deezer", "apple"]), finder("c", ["deezer"])];
    const step = steps({
      a: { links: [deezer("1", "fuzzy"), apple("1")] },
      b: { links: [deezer("2", "isrc"), apple("2")] },
      c: { links: [deezer("3", "isrc")] },
    });
    const result = await findRealLinks(SOURCE, ["deezer", "apple"], step.findLinks, finders);
    expect(result.links).toEqual([deezer("2", "isrc"), apple("1")]);
  });

  it("drops links for a music app that wasn't missing, and links off the music app's own host", async () => {
    const offHost: MusicAppLink = { ...deezer("2", "isrc"), url: "https://evil.example/track/2" };
    const step = steps({ a: { links: [apple("1"), offHost] } });
    const result = await findRealLinks(SOURCE, ["deezer"], step.findLinks, [finder("a", ["deezer", "apple"])]);
    expect(result.links).toEqual([]);
  });

  it("reports a finder that failed", async () => {
    const step = steps({ deezer: { failed: true, calls: 1 }, apple: { calls: 2 } });
    const result = await findRealLinks(SOURCE, ["deezer", "apple"], step.findLinks, [
      finder("deezer", ["deezer"]),
      finder("apple", ["apple"]),
    ]);
    expect(result).toMatchObject({ failed: true });
  });

  it("hands on each music app's link as soon as every finder covering that music app has answered", async () => {
    let appleAnswers: () => void = () => {};
    const appleAnswered = new Promise<void>((resolve) => (appleAnswers = resolve));
    const handed: string[][] = [];
    const step = steps({
      deezer: { links: [deezer("1", "fuzzy")] },
      apple: async () => (await appleAnswered, { links: [apple("1")] }),
    });
    const pending = findRealLinks(
      SOURCE,
      ["deezer", "apple"],
      step.findLinks,
      [finder("deezer", ["deezer"]), finder("apple", ["apple"])],
      async (links) => {
        handed.push(links.map((found) => found.musicApp));
      },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(handed).toEqual([["deezer"]]);
    appleAnswers();
    await pending;
    expect(handed).toEqual([["deezer"], ["apple"]]);
  });

  it("holds a music app's link until its other finder answers, then hands on the stronger one", async () => {
    const handed: MusicAppLink[][] = [];
    const strong = { ...apple("2"), match: "isrc" as const };
    const step = steps({ first: { links: [apple("1")] }, second: async () => ({ links: [strong] }) });
    await findRealLinks(
      SOURCE,
      ["apple"],
      step.findLinks,
      [finder("first", ["apple"]), finder("second", ["apple"])],
      async (links) => void handed.push(links),
    );
    expect(handed).toEqual([[strong]]);
  });
});

function realFinders(
  routes: Record<string, Recorded>,
  all: readonly AnyFinder[] = FINDERS,
  secrets: Record<string, string> = {},
) {
  const fake = recordedFetcher(routes);
  const logged: Array<Record<string, unknown>> = [];
  const log = (entry: Record<string, unknown>) => void logged.push(entry);
  const apple = appleAccess({ gate: itunesGate(() => null), now: () => 1, log });
  const tidal = tidalAccess({ now: () => 1, sharedCache: () => null });
  const lookups = localLookups({
    fetcher: fake.fetch,
    log,
    apple,
    tidal,
    finders: switchedOn(secrets, all),
    isrcSources: ISRC_SOURCES,
    sourceMusicApps: switchedOn(secrets, SOURCE_MUSIC_APPS),
    lines: env.LINES,
    env: secrets,
  });
  return { fake, logged, findLinks: lookups.findLinks };
}

describe("the Deezer finder", () => {
  it("separates Deezer failing from Deezer having no match", async () => {
    const down = realFinders({ "https://api.deezer.com/": { status: 500 } });
    expect(await down.findLinks("deezer", SOURCE)).toEqual({ links: [], details: {}, failed: true, calls: 1 });
    expect(down.logged).toContainEqual(expect.objectContaining({ event: "target_failed", finder: "deezer" }));

    const noMatch = realFinders({ "https://api.deezer.com/search": { body: deezerSearchJson } });
    expect(await noMatch.findLinks("deezer", { ...SOURCE, durationMs: 100_000 })).toEqual({
      links: [],
      details: {},
      failed: false,
      calls: 1,
    });
  });

  it("finds Deezer's track by the fuzzy rule, with its details", async () => {
    const { findLinks } = realFinders({ "https://api.deezer.com/search": { body: deezerSearchJson } });
    expect(await findLinks("deezer", SOURCE)).toMatchObject({
      failed: false,
      calls: 1,
      links: [{ musicApp: "deezer", match: "fuzzy", url: "https://www.deezer.com/track/14408104" }],
      details: { isrc: "GBARL0600786", artist: "Rick Astley", durationMs: 211_000 },
    });
  });

  it("finds Deezer's track by album for a song whose music app gives no length, and nothing on another album", async () => {
    const { findLinks } = realFinders({ "https://api.deezer.com/search": { body: deezerSearchJson } });
    const lengthless: TrackMeta = { ...SOURCE, durationMs: null, noLength: true };
    expect(await findLinks("deezer", { ...lengthless, album: "Reeling in the Decades" })).toMatchObject({
      links: [{ musicApp: "deezer", match: "fuzzy", url: "https://www.deezer.com/track/14408104" }],
      details: { isrc: "GBARL0600786", durationMs: 211_000 },
    });
    // That album is in the answer, but only with other mixes of the song.
    expect(await findLinks("deezer", { ...lengthless, album: "Whenever You Need Somebody" })).toEqual({
      links: [],
      details: {},
      failed: false,
      calls: 1,
    });
    expect(await findLinks("deezer", lengthless)).toEqual({ links: [], details: {}, failed: false, calls: 0 });
  });

  it("can run from an ISRC alone, or from an artist and a length", async () => {
    const { findLinks, fake } = realFinders({});
    const titleOnly = { ...SOURCE, artist: "", durationMs: null };
    expect(await findLinks("deezer", titleOnly)).toEqual({ links: [], details: {}, failed: false, calls: 0 });
    expect(await findLinks("deezer", { ...SOURCE, durationMs: null })).toEqual({
      links: [],
      details: {},
      failed: false,
      calls: 0,
    });
    expect(fake.calls).toHaveLength(0);
  });
});

describe("the Apple finder", () => {
  it("doesn't ask Apple at all without an artist and a length to compare", async () => {
    const { findLinks, fake } = realFinders({});
    expect(await findLinks("apple", { ...SOURCE, artist: "" })).toEqual({
      links: [],
      details: {},
      failed: false,
      calls: 0,
    });
    expect(await findLinks("apple", { ...SOURCE, durationMs: null })).toEqual({
      links: [],
      details: {},
      failed: false,
      calls: 0,
    });
    expect(fake.calls).toHaveLength(0);
  });
});

describe("a finder that names a secret", () => {
  const TIDAL: MusicAppLink = {
    musicApp: "tidal",
    trackId: "490851477",
    url: "https://tidal.com/track/490851477",
    match: "isrc",
  };
  const keyed: Finder = {
    name: "keyed",
    musicApps: ["tidal"],
    secrets: ["TEST_KEY"],
    canRun: () => true,
    async find(_details, { fetcher, secrets }) {
      const answer = await ask(fetcher, `https://keyed.test/search?key=${secrets.TEST_KEY}`, {
        label: "Keyed",
        read: "json",
      });
      if (answer.kind !== "answered") throw answer.error;
      return { links: [TIDAL], details: {} };
    },
  };
  const ALL = [...FINDERS, keyed];
  const SET = { TEST_KEY: "s3cret", SOMEONE_ELSES: "other" };

  it("runs with the secret set, and is handed it", async () => {
    const { findLinks, fake } = realFinders({ "https://keyed.test/": { body: "{}" } }, ALL, SET);
    expect(await findLinks("keyed", SOURCE)).toEqual({ links: [TIDAL], details: {}, failed: false, calls: 1 });
    expect(fake.calls).toEqual(["https://keyed.test/search?key=s3cret"]);
  });

  it.each([401, 403])(
    "finds nothing, and hasn't failed, when the music app answers its key with %i, and logs it by name",
    async (status) => {
      const { findLinks, logged } = realFinders({ "https://keyed.test/": { status } }, ALL, SET);
      expect(await findLinks("keyed", SOURCE)).toEqual({ links: [], details: {}, failed: false, calls: 1 });
      expect(logged).toEqual([{ event: "key_rejected", finder: "keyed", status }]);
    },
  );

  it("has failed on any other answer, as a finder without a key has", async () => {
    const { findLinks, logged } = realFinders({ "https://keyed.test/": { status: 500 } }, ALL, SET);
    expect(await findLinks("keyed", SOURCE)).toEqual({ links: [], details: {}, failed: true, calls: 1 });
    expect(logged).toContainEqual(expect.objectContaining({ event: "target_failed", finder: "keyed" }));
  });

  it("leaves a 403 from a finder that names no secret a failure: there is no key to have been rejected", async () => {
    const { findLinks } = realFinders({ "https://api.deezer.com/": { status: 403 } });
    expect(await findLinks("deezer", SOURCE)).toEqual({ links: [], details: {}, failed: true, calls: 1 });
  });
});
