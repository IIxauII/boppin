import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { ask } from "../../src/http/http";
import type { Log } from "../../src/lib/log";
import { ISRC_SOURCES } from "../../src/isrc-sources/isrc-sources";
import { localLookups } from "../../src/look-steps/lookups";
import { appleAccess } from "../../src/music-apps/apple/apple";
import { itunesGate } from "../../src/music-apps/apple/itunes";
import { tidalAccess } from "../../src/music-apps/tidal/tidal";
import { FINDERS } from "../../src/finders/real-links";
import type { AnyFinder, Finder } from "../../src/music-apps/finder-types";
import { switchedOn, type SecretValues } from "../../src/lib/secrets";
import { SOURCE_MUSIC_APPS } from "../../src/music-apps/source-music-apps";
import type { MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../../src/lib/types";
import deezerSearchJson from "../fixtures/deezer-search.json?raw";
import { recordedFetcher, type Routes } from "../helpers";
import { SOURCE } from "./finder-doubles";

function realFinders(routes: Routes, all: readonly AnyFinder[] = FINDERS, secrets: SecretValues = {}) {
  const fake = recordedFetcher(routes);
  const logged: Array<Record<string, unknown>> = [];
  const log: Log = (entry) => void logged.push(entry);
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

describe("the Deezer finder for a song whose music app gives no length", () => {
  it("finds Deezer's track by album for a song whose music app gives no length, and nothing on another album", async () => {
    const { findLinks } = realFinders({ "https://api.deezer.com/search": { body: deezerSearchJson } });
    const lengthless: TrackMeta = { ...SOURCE, durationMs: null, noLength: true };
    expect(await findLinks("deezer", { ...lengthless, album: "Reeling in the Decades" })).toMatchObject({
      links: [{ musicApp: "deezer", match: "fuzzy", url: "https://www.deezer.com/track/14408104" }],
      details: { isrc: "GBARL0600786", durationMs: 211_000 },
    });
    expect(await findLinks("deezer", { ...lengthless, album: "Whenever You Need Somebody" })).toEqual({
      links: [],
      details: {},
      failed: false,
      calls: 1,
    });
    expect(await findLinks("deezer", lengthless)).toEqual({ links: [], details: {}, failed: false, calls: 0 });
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
