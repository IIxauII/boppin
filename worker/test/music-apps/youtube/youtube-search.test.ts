import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { BopStore } from "../../../src/bops/bop-store";
import type { Bop, MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../../../src/lib/types";
import { resetBops, storedMatches, testBopStore, testStart } from "../../bops";
import innerTubeRickJson from "../../fixtures/innertube-search-rick.json?raw";
import musicBrainzJson from "../../fixtures/musicbrainz-isrc.json?raw";
import quotaExceededJson from "../../fixtures/youtube-quota-exceeded.json?raw";
import searchRickJson from "../../fixtures/youtube-search-rick.json?raw";
import videosRickJson from "../../fixtures/youtube-videos-rick.json?raw";
import { linesDrained } from "../../lines";
import { musicBrainzAnswers, musicBrainzCalls, relation } from "../../musicbrainz";
import { switchOnYouTube, youTubeAnswers, youTubeCalls } from "../../youtube";

let T0 = testStart();

beforeEach(async () => {
  await resetBops();
  T0 = testStart();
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
const FOUND = {
  search: { body: searchRickJson },
  videos: { body: videosRickJson },
  innerTube: { body: innerTubeRickJson },
};

async function paste(store: BopStore): Promise<Bop> {
  const { bop, lockUntil } = await store.recordPaste({
    source: { meta: RICK, link: SPOTIFY },
    links: [],
    details: {},
    failed: false,
    pastedLinks: [],
  });
  await store.recordLook({ bop, source: null, links: [], details: {}, failed: false, lockUntil: lockUntil! });
  await linesDrained();
  return bop;
}

async function endedWell(store: (now: number) => BopStore, bop: Bop): Promise<void> {
  const opened = (await store(T0).open(bop.recording.id))!;
  expect(opened.looking).toBe(false);
  expect(store(T0 + 11 * 60 * 1000).isDue(opened.bop)).toBe(false);
}

const storeAt = (now: number) => testBopStore(() => now);

describe("the YouTube Music search finder", () => {
  it("finds a new bop's YouTube Music link when MusicBrainz has none", async () => {
    switchOnYouTube();
    musicBrainzAnswers({ [RICK.isrc!]: TIDAL_ONLY });
    youTubeAnswers(FOUND);
    const bop = await paste(storeAt(T0));

    expect(youTubeCalls).toEqual(["search", "videos"]);
    expect(
      (await env.BOPS.getByName(bop.recording.id).read())!.links.find((link) => link.musicApp === "youtube"),
    ).toEqual({
      musicApp: "youtube",
      trackId: "rickTopic01",
      url: "https://music.youtube.com/watch?v=rickTopic01",
      match: "fuzzy",
    });
  });

  it("spends no search on a bop MusicBrainz has a YouTube link for", async () => {
    switchOnYouTube();
    musicBrainzAnswers({ [RICK.isrc!]: { body: musicBrainzJson } });
    youTubeAnswers(FOUND);
    const bop = await paste(storeAt(T0));

    expect(youTubeCalls).toEqual([]);
    expect(await storedMatches(bop.recording.id)).toMatchObject({ youtube: "isrc" });
  });

  it("is switched off without its key, and the look ends well", async () => {
    musicBrainzAnswers({ [RICK.isrc!]: TIDAL_ONLY });
    youTubeAnswers(FOUND);
    const bop = await paste(storeAt(T0));

    expect(musicBrainzCalls).toHaveLength(1);
    expect(youTubeCalls).toEqual([]);
    expect(await storedMatches(bop.recording.id)).not.toHaveProperty("youtube");
    await endedWell(storeAt, bop);
  });
});

const DAY = 24 * 60 * 60 * 1000;

async function recheck(store: BopStore, bop: Bop): Promise<void> {
  const lockUntil = await store.startLook(bop.recording.id);
  expect(lockUntil).not.toBeNull();
  await store.recordLook({ bop, source: null, links: [], details: {}, failed: false, lockUntil: lockUntil! });
  await linesDrained();
}

describe("the YouTube Music search on a re-check", () => {
  it("searches once on a re-check of a bop made before it, and not again on a re-check within 30 days", async () => {
    musicBrainzAnswers({ [RICK.isrc!]: TIDAL_ONLY });
    const bop = await paste(storeAt(T0));
    expect(youTubeCalls).toEqual([]);

    switchOnYouTube();
    await recheck(storeAt(T0 + DAY), bop);
    expect(youTubeCalls).toEqual(["search"]);

    await recheck(storeAt(T0 + 2 * DAY), bop);
    expect(musicBrainzCalls).toHaveLength(1);
    expect(youTubeCalls).toEqual(["search"]);
    await endedWell(storeAt, bop);
  });
});

const youTubeLine = () => env.LINES.getByName("youtube");

async function spendTheDay(calls = 100): Promise<void> {
  const today = Math.floor(Date.now() / DAY);
  await runInDurableObject(youTubeLine(), (_, state) =>
    state.storage.sql.exec("INSERT INTO spent (day, calls) VALUES (?, ?)", today, calls),
  );
}

function spentToday(): Promise<number | undefined> {
  return runInDurableObject(
    youTubeLine(),
    (_, state) => state.storage.sql.exec<{ calls: number }>("SELECT calls FROM spent").toArray()[0]?.calls,
  );
}

describe("a day's YouTube searches", () => {
  it("answers nothing once the day's searches are used up while InnerTube is switched off, and the next look searches", async () => {
    switchOnYouTube();
    musicBrainzAnswers({ [RICK.isrc!]: TIDAL_ONLY });
    youTubeAnswers(FOUND);
    await spendTheDay();
    const bop = await paste(storeAt(T0));

    expect(youTubeCalls).toEqual([]);
    await endedWell(storeAt, bop);

    await runInDurableObject(youTubeLine(), (_, state) => state.storage.sql.exec("DELETE FROM spent"));
    await recheck(storeAt(T0 + DAY), bop);
    expect(youTubeCalls).toEqual(["search", "videos"]);
    expect(await storedMatches(bop.recording.id)).toMatchObject({ youtube: "fuzzy" });
  });

  it("finds a new bop's YouTube Music link through InnerTube once the day's searches are used up", async () => {
    switchOnYouTube({ innerTube: true });
    musicBrainzAnswers({ [RICK.isrc!]: TIDAL_ONLY });
    youTubeAnswers(FOUND);
    await spendTheDay();
    const bop = await paste(storeAt(T0));

    expect(youTubeCalls).toEqual(["innertube"]);
    expect(
      (await env.BOPS.getByName(bop.recording.id).read())!.links.find((link) => link.musicApp === "youtube"),
    ).toEqual({
      musicApp: "youtube",
      trackId: "lYBUbBu4W08",
      url: "https://music.youtube.com/watch?v=lYBUbBu4W08",
      match: "fuzzy",
    });
    expect(await spentToday()).toBe(100);
    await endedWell(storeAt, bop);
  });

  it("calls no InnerTube while the day has searches left", async () => {
    switchOnYouTube({ innerTube: true });
    musicBrainzAnswers({ [RICK.isrc!]: TIDAL_ONLY });
    youTubeAnswers(FOUND);
    await spendTheDay(99);
    const bop = await paste(storeAt(T0));

    expect(youTubeCalls).toEqual(["search", "videos"]);
    expect(await spentToday()).toBe(100);
    expect(await storedMatches(bop.recording.id)).toMatchObject({ youtube: "fuzzy" });
  });
});

describe("YouTube saying its quota is spent", () => {
  it("asks InnerTube in the same turn when YouTube says the quota is spent before the line's count is", async () => {
    switchOnYouTube({ innerTube: true });
    musicBrainzAnswers({ [RICK.isrc!]: TIDAL_ONLY });
    youTubeAnswers({ ...FOUND, search: { status: 403, body: quotaExceededJson } });
    await spendTheDay(40);
    const bop = await paste(storeAt(T0));

    expect(youTubeCalls).toEqual(["search", "innertube"]);
    expect(await storedMatches(bop.recording.id)).toMatchObject({ youtube: "fuzzy" });
    expect(await spentToday()).toBe(40);
    await endedWell(storeAt, bop);
  });

  it("answers nothing when YouTube says the quota is spent while InnerTube is switched off, and the next look searches", async () => {
    switchOnYouTube();
    musicBrainzAnswers({ [RICK.isrc!]: TIDAL_ONLY });
    youTubeAnswers({ search: { status: 403, body: quotaExceededJson } });
    await spendTheDay(40);
    const bop = await paste(storeAt(T0));

    expect(youTubeCalls).toEqual(["search"]);
    expect(await spentToday()).toBe(40);
    await endedWell(storeAt, bop);

    await runInDurableObject(youTubeLine(), (_, state) => state.storage.sql.exec("DELETE FROM cooldown"));
    youTubeAnswers(FOUND);
    await recheck(storeAt(T0 + DAY), bop);
    expect(await storedMatches(bop.recording.id)).toMatchObject({ youtube: "fuzzy" });
  });
});

describe("InnerTube giving no answer", () => {
  it("answers nothing when InnerTube's answer is in a shape it doesn't know, and the next look asks again", async () => {
    switchOnYouTube({ innerTube: true });
    musicBrainzAnswers({ [RICK.isrc!]: TIDAL_ONLY });
    youTubeAnswers({ ...FOUND, innerTube: { body: JSON.stringify({ contents: {} }) } });
    await spendTheDay();
    const bop = await paste(storeAt(T0));

    expect(youTubeCalls).toEqual(["innertube"]);
    expect(await storedMatches(bop.recording.id)).not.toHaveProperty("youtube");
    await endedWell(storeAt, bop);

    youTubeAnswers(FOUND);
    await recheck(storeAt(T0 + DAY), bop);
    expect(youTubeCalls).toEqual(["innertube", "innertube"]);
    expect(await storedMatches(bop.recording.id)).toMatchObject({ youtube: "fuzzy" });
  });

  it("answers nothing when InnerTube blocks the call, and the next look asks again", async () => {
    switchOnYouTube({ innerTube: true });
    musicBrainzAnswers({ [RICK.isrc!]: TIDAL_ONLY });
    youTubeAnswers({ ...FOUND, innerTube: { status: 429 } });
    await spendTheDay();
    const bop = await paste(storeAt(T0));

    expect(youTubeCalls).toEqual(["innertube"]);
    await endedWell(storeAt, bop);

    youTubeAnswers(FOUND);
    await recheck(storeAt(T0 + DAY), bop);
    expect(youTubeCalls).toEqual(["innertube", "innertube"]);
    expect(await storedMatches(bop.recording.id)).toMatchObject({ youtube: "fuzzy" });
  });
});
