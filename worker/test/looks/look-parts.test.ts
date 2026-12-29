import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { lineOf } from "../../src/lines/line";
import { lookParts } from "../../src/looks/look-parts";
import { appleAccess } from "../../src/music-apps/apple/apple";
import { itunesGate } from "../../src/music-apps/apple/itunes";
import { tidalAccess } from "../../src/music-apps/tidal/tidal";
import { FINDERS } from "../../src/finders/real-links";
import type { Finder } from "../../src/music-apps/finder-types";
import type { MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../../src/lib/types";
import { resetBops, testBopStore, testStart } from "../bops";
import searchRickJson from "../fixtures/youtube-search-rick.json?raw";
import videosRickJson from "../fixtures/youtube-videos-rick.json?raw";
import { recordedFetcher } from "../helpers";
import { linesBase, linesDrained } from "../lines";
import { musicBrainzAnswers, musicBrainzSearches, relation } from "../musicbrainz";
import { switchOnYouTube, youTubeAnswers, youTubeCalls } from "../youtube";

let T0 = testStart();

beforeEach(async () => {
  await resetBops();
  T0 = testStart();
});

const names = (list: readonly { readonly name: string }[]) => list.map((entry) => entry.name);
const now = () => T0;
const log = () => {};

const secretsGiven: unknown[] = [];
const keyed: Finder = {
  name: "keyed",
  musicApps: ["amazon"],
  secrets: ["TEST_SECRET"],
  canRun: () => true,
  find: (_, tools) => {
    secretsGiven.push(tools.secrets);
    return Promise.resolve({ links: [], details: {} });
  },
};

describe("a look's parts", () => {
  it("switches a finder, an ISRC source and a source music app on by the same record", () => {
    const off = lookParts(env, { now, log, secrets: { TIDAL_CLIENT_ID: "id" } });
    expect(names(off.finders)).not.toContain("tidal");
    expect(names(off.isrcSources)).not.toContain("tidal");
    expect(off.sourceMusicApps.map((musicApp) => musicApp.id)).not.toContain("tidal");

    const on = lookParts(env, { now, log, secrets: { TIDAL_CLIENT_ID: "id", TIDAL_CLIENT_SECRET: "secret" } });
    expect(names(on.finders)).toEqual(["deezer", "apple", "tidal", "musicbrainz", "qqmusic", "bandcamp"]);
    expect(names(on.isrcSources)).toEqual(["deezer", "tidal", "musicbrainz"]);
    expect(on.sourceMusicApps.map((musicApp) => musicApp.id)).toContain("tidal");
    expect(on.secretsFor(on.finders[2]!)).toEqual({ TIDAL_CLIENT_ID: "id", TIDAL_CLIENT_SECRET: "secret" });
  });

  it("reads secrets from the Worker's env unless it is given a record", () => {
    const parts = lookParts(env, { now, log, allFinders: [keyed] });
    expect(names(parts.finders)).toEqual(["keyed"]);
    expect(parts.secretsFor(keyed)).toEqual({ TEST_SECRET: "test-secret-value" });
    expect(names(lookParts(env, { now, log, allFinders: [keyed], secrets: {} }).finders)).toEqual([]);
  });
});

const RICK: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 213_573,
  artworkUrl: null,
  isrc: "GBARL0600786",
};
const SPOTIFY: MusicAppLink = {
  musicApp: "spotify",
  trackId: "4uLU6hMCjMI75M1A2tKUQC",
  url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  match: "source",
};

describe("the steps a look's parts run right here", () => {
  it("gives the steps run right here the list its store has, and the store the request reads", async () => {
    const fake = recordedFetcher({});
    const through = () => ({
      fetcher: fake.fetch,
      apple: appleAccess({ gate: itunesGate(() => null), now, log }),
      tidal: tidalAccess({ now, sharedCache: () => null }),
    });
    secretsGiven.length = 0;

    const off = lookParts(env, { now, log, allFinders: [...FINDERS, keyed], secrets: {} });
    expect((await off.inProcessSteps(through()).findLinks("keyed", RICK)).failed).toBe(true);
    expect(secretsGiven).toEqual([]);

    const on = lookParts(env, { now, log, allFinders: [...FINDERS, keyed] });
    const steps = on.inProcessSteps(through());
    expect((await steps.findLinks("keyed", RICK)).failed).toBe(false);
    expect(secretsGiven).toEqual([{ TEST_SECRET: "test-secret-value" }]);

    const { bop } = await steps.recordPaste({
      source: { meta: RICK, link: SPOTIFY },
      links: [],
      details: {},
      failed: false,
      pastedLinks: [],
    });
    const forRequest = on.forRequest(steps);
    expect(forRequest.store).toBe(on.store());
    expect((await forRequest.store.find({ isrcs: [RICK.isrc!] }))?.recording.id).toBe(bop.recording.id);
  });
});

describe("a store and the line it queues into", () => {
  const TIDAL_ONLY = {
    body: JSON.stringify({
      isrc: RICK.isrc,
      recordings: [
        {
          length: RICK.durationMs,
          relations: [relation("https://tidal.com/browse/track/490851477")],
        },
      ],
    }),
  };

  async function looked() {
    const store = testBopStore(() => T0);
    const { bop, lockUntil } = await store.recordPaste({
      source: { meta: RICK, link: SPOTIFY },
      links: [],
      details: {},
      failed: false,
      pastedLinks: [],
    });
    await store.recordLook({ bop, source: null, links: [], details: {}, failed: false, lockUntil: lockUntil! });
    await linesDrained();
    return { store, id: bop.recording.id };
  }

  it("both have a queued finder its secret switches on: the line asks it", async () => {
    expect(FINDERS.find((finder) => finder.name === "youtube")?.secrets).toContain("YOUTUBE_API_KEY");
    switchOnYouTube();
    musicBrainzAnswers({ [RICK.isrc!]: TIDAL_ONLY });
    youTubeAnswers({ search: { body: searchRickJson }, videos: { body: videosRickJson } });
    await looked();
    expect(youTubeCalls).toEqual(["search", "videos"]);
  });

  it("neither has one that is switched off: the store doesn't queue it, and the line drops a bop queued for it", async () => {
    musicBrainzAnswers({ [RICK.isrc!]: TIDAL_ONLY });
    const { store, id } = await looked();
    expect((await store.open(id))?.looking).toBe(false);
    await lineOf(env.LINES, "youtube").enqueue("youtube", id);
    await linesDrained();
    expect(youTubeCalls).toEqual([]);
  });
});

describe("the tests' lines", () => {
  it("refuse a request no recorded answer covers, naming it", async () => {
    await expect(linesBase(env).fetcher("https://example.test/")).rejects.toThrow(
      "unexpected request in a line: https://example.test/",
    );
  });

  it("have the request by the time their fetcher returns, as the gap's stamp needs", async () => {
    const answer = linesBase(env).fetcher("https://musicbrainz.org/ws/2/recording?query=early");
    expect(musicBrainzSearches.map((search) => search.query)).toEqual(["early"]);
    await answer;
  });
});
