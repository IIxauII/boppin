import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { AnsweredError, NotAnswered } from "../src/lib/errors";
import type { BopStore } from "../src/bop-store";
import { lineOf } from "../src/line";
import { musicBrainzFinder } from "../src/music-apps/musicbrainz";
import type { MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../src/types";
import { foundLink, resetBops, storedMatches, storedTables, testBopStore } from "./bops";
import { inTurn, type Recorded } from "./helpers";
import isrcJson from "./fixtures/musicbrainz-isrc.json?raw";
import { addQueuedFinder, addQueuedIsrcSource, lineGapMs, linesDrained } from "./lines";
import searchGotyeJson from "./fixtures/musicbrainz-search-gotye.json?raw";
import {
  musicBrainzAnswers,
  musicBrainzCalls,
  musicBrainzHeld,
  musicBrainzSearchAnswers,
  musicBrainzSearches,
} from "./musicbrainz";

const BUSY: Recorded = {
  status: 503,
  body: '{"error": "The MusicBrainz web server is currently busy. Please try again later."}',
};
const unknownIsrc = (): Recorded => ({ status: 404, body: "{}" });
const GAP_MS = lineGapMs(musicBrainzFinder);
const enqueue = (id: string, finder = "musicbrainz") => lineOf(env.LINES, finder).enqueue(finder, id);

const RICK: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 213_573,
  artworkUrl: null,
  isrc: "GBARL0600786",
};
const OTHER: TrackMeta = {
  title: "Get Lucky",
  artist: "Daft Punk",
  album: null,
  durationMs: 248_413,
  artworkUrl: null,
  isrc: "USQX91300809",
};
const THIRD: TrackMeta = {
  title: "Take On Me",
  artist: "a-ha",
  album: null,
  durationMs: 225_280,
  artworkUrl: null,
  isrc: "NOAAA8500001",
};

const spotify = (id: string): MusicAppLink => ({
  musicApp: "spotify",
  trackId: id,
  url: `https://open.spotify.com/track/${id}`,
  match: "source",
});
const youtube = (id: string): MusicAppLink => ({
  musicApp: "youtube",
  trackId: id,
  url: `https://music.youtube.com/watch?v=${id}`,
  match: "fuzzy",
});

/** A bop as a paste stores it, checked now. */
async function seed(meta: TrackMeta = RICK): Promise<{ readonly store: BopStore; readonly id: string }> {
  const store = testBopStore(() => Date.now());
  const { bop } = await store.recordPaste({
    source: { meta, link: spotify(`track${meta.isrc}`) },
    links: [],
    details: {},
    failed: false,
    pastedLinks: [],
  });
  return { store, id: bop.recording.id };
}

const GONE = "Gone1234";

async function expectNoBop(id: string): Promise<void> {
  expect(await env.BOPS.getByName(id).read()).toBeNull();
  expect(await storedTables(id)).toEqual([]);
  expect(
    await runInDurableObject(env.BOPS.getByName(id), async (_, state) => ({
      alarm: await state.storage.getAlarm(),
      keys: [...(await state.storage.list()).keys()],
    })),
  ).toEqual({ alarm: null, keys: [] });
  expect(await env.DB.prepare("SELECT bop_id FROM bop_by_track WHERE bop_id = ?").bind(id).all()).toMatchObject({
    results: [],
  });
}

beforeEach(resetBops);

describe("the MusicBrainz finder's line", () => {
  it("sends two bops queued in the same moment at least its gap apart, a second or more on boppin.de", async () => {
    expect(musicBrainzFinder.queued.gapMs).toBeGreaterThanOrEqual(1000);
    const [rick, other] = await Promise.all([seed(RICK), seed(OTHER)]);
    await Promise.all([enqueue(rick.id), enqueue(other.id)]);
    await linesDrained();
    expect(musicBrainzCalls.map((call) => call.isrc).toSorted()).toEqual(["GBARL0600786", "USQX91300809"]);
    const [first, second] = musicBrainzCalls;
    expect(second!.at - first!.at).toBeGreaterThanOrEqual(GAP_MS);
  });

  it("looks up a bop queued twice once, and once more only after the next re-check's wait", async () => {
    const { id } = await seed();
    expect(await Promise.all([enqueue(id), enqueue(id)])).toEqual([true, true]);
    await linesDrained();
    expect(await enqueue(id)).toBe(false);
    await linesDrained();
    expect(musicBrainzCalls).toHaveLength(1);
  });

  it("doesn't call again for a bop queued while its call is out", async () => {
    const { id } = await seed();
    const musicBrainz = musicBrainzHeld({});
    await enqueue(id);
    while (musicBrainzCalls.length === 0) await scheduler.wait(10);
    expect(await enqueue(id)).toBe(true);
    musicBrainz.release();
    await linesDrained();
    expect(musicBrainzCalls).toHaveLength(1);
  });

  it("stores the links it finds in the bop that waited", async () => {
    const { id } = await seed();
    musicBrainzAnswers({ GBARL0600786: { body: isrcJson } });
    await enqueue(id);
    await linesDrained();
    expect(await storedMatches(id)).toEqual({
      spotify: "source",
      apple: "isrc",
      deezer: "isrc",
      youtube: "isrc",
      tidal: "isrc",
    });
  });

  it("puts a busy answer back in the line, and after 3 tries marks the bop's look failed and changes nothing else", async () => {
    const { store, id } = await seed();
    const before = (await env.BOPS.getByName(id).read())!;
    musicBrainzAnswers(() => BUSY);
    await enqueue(id);
    await linesDrained();

    expect(musicBrainzCalls.map((call) => call.isrc)).toEqual(["GBARL0600786", "GBARL0600786", "GBARL0600786"]);
    const after = (await env.BOPS.getByName(id).read())!;
    expect(after.links).toEqual(before.links);
    expect({ ...after.recording, checkedAt: 0 }).toEqual({ ...before.recording, checkedAt: 0 });
    // A failed look is due again ten minutes later, not a day.
    const bop = (await store.find({ id }))!;
    expect(testBopStore(() => Date.now() + 9 * 60 * 1000).isDue(bop)).toBe(false);
    expect(testBopStore(() => Date.now() + 11 * 60 * 1000).isDue(bop)).toBe(true);
  });

  it("gets past one busy answer to the bop behind it, and back to the first", async () => {
    const [rick, other] = [await seed(RICK), await seed(OTHER)];
    const answers: Record<string, () => Recorded> = {
      GBARL0600786: inTurn(() => BUSY, unknownIsrc),
      USQX91300809: unknownIsrc,
    };
    musicBrainzAnswers((isrc) => answers[isrc]!());
    await enqueue(rick.id);
    await enqueue(other.id);
    await linesDrained();
    expect(musicBrainzCalls.map((call) => call.isrc)).toEqual(["GBARL0600786", "USQX91300809", "GBARL0600786"]);
  });

  it("makes no call for a bop that got a real link for each of the finder's music apps while it waited", async () => {
    const { store, id } = await seed();
    const musicApps = ["apple", "deezer", "youtube", "tidal", "qobuz", "audiomack"] as const;
    await store.recordFound(
      id,
      musicApps.map((musicApp) => foundLink(musicApp)),
    );
    await enqueue(id);
    await linesDrained();
    expect(musicBrainzCalls).toEqual([]);
  });

  // A deploy that deletes every bop's object keeps the lines, so their waiting calls can name a bop that is gone.
  it("ends a waiting call for a bop that no longer exists without making a bop or filling its empty object", async () => {
    await enqueue(GONE);
    await linesDrained();
    expect(musicBrainzCalls).toEqual([]);
    await expectNoBop(GONE);
  });

  it("stores nothing when the answer comes for a bop that no longer exists", async () => {
    await testBopStore(() => Date.now()).recordQueued(GONE, "musicbrainz", {
      kind: "answered",
      links: [youtube("dQw4w9WgXcQ")],
    });
    await expectNoBop(GONE);
  });
});

describe("a paste's call waited for at the front of the MusicBrainz line", () => {
  const GOTYE: TrackMeta = {
    title: "Somebody That I Used To Know",
    artist: "Gotye, Kimbra",
    album: null,
    durationMs: 244_973,
    artworkUrl: null,
    isrc: null,
  };
  const askFirst = (details: TrackMeta = GOTYE, until = Date.now() + 3000) =>
    lineOf(env.LINES, "musicbrainz").askFirst("musicbrainz", details, until);

  it("comes back with the ISRCs of the recording its search picks", async () => {
    musicBrainzSearchAnswers(() => ({ body: searchGotyeJson }));
    expect(await askFirst()).toEqual({
      kind: "answered",
      isrcs: ["CAEZ11200024", "GBUM71111004", "AUZS21100040"],
      calls: 1,
    });
    expect(musicBrainzSearches.map((search) => search.query)).toEqual([
      'recording:"Somebody That I Used To Know" AND artist:"Gotye" AND dur:[241973 TO 247973]',
    ]);
  });

  it("searches on the whole name of an artist whose name starts like a featuring credit", async () => {
    await askFirst({ ...GOTYE, artist: "FTISLAND, Vsnares" });
    expect(musicBrainzSearches.map((search) => search.query)).toEqual([
      'recording:"Somebody That I Used To Know" AND artist:"FTISLAND" AND dur:[241973 TO 247973]',
    ]);
  });

  it("makes no call once the paste has stopped waiting for it", async () => {
    const { id } = await seed();
    await enqueue(id);
    while (musicBrainzCalls.length === 0) await scheduler.wait(10);
    // Counted from the bop's call, not from now: the paste gives up halfway through the gap however late this test gets here.
    expect(await askFirst(GOTYE, musicBrainzCalls[0]!.at + GAP_MS / 2)).toEqual({
      kind: "failed",
      error: "the paste stopped waiting",
      calls: 0,
    });
    await linesDrained();
    expect(musicBrainzSearches).toEqual([]);
  });

  it("is served before the bops already waiting, the gap after the call before it and the gap before the next", async () => {
    const bops = [await seed(RICK), await seed(OTHER), await seed(THIRD)];
    // The first bop's call is held until the paste's is in the line: with the tests' short gap, a slow run could reach the second bop's turn first.
    const musicBrainz = musicBrainzHeld({});
    for (const bop of bops) await enqueue(bop.id);
    while (musicBrainzCalls.length === 0) await scheduler.wait(10);
    const line = lineOf(env.LINES, "musicbrainz");
    const waited = line.askFirst("musicbrainz", GOTYE, Date.now() + 3000);
    // One stub's calls reach the line in the order they were made: once this one is back, the paste's is in.
    await line.enqueue("musicbrainz", bops[0]!.id);
    musicBrainz.release();
    expect(await waited).toEqual({ kind: "answered", isrcs: [], calls: 1 });
    await linesDrained();

    const [search] = musicBrainzSearches;
    const [first, second, third] = musicBrainzCalls;
    expect(musicBrainzCalls).toHaveLength(3);
    expect(search!.at - first!.at).toBeGreaterThanOrEqual(GAP_MS);
    expect(second!.at - search!.at).toBeGreaterThanOrEqual(GAP_MS);
    expect(third!.at - second!.at).toBeGreaterThanOrEqual(GAP_MS);
  });

  it("is tried once more the gap after a busy answer", async () => {
    musicBrainzSearchAnswers(
      inTurn(
        () => BUSY,
        () => ({ body: searchGotyeJson }),
      ),
    );
    expect(await askFirst()).toEqual({
      kind: "answered",
      isrcs: ["CAEZ11200024", "GBUM71111004", "AUZS21100040"],
      calls: 2,
    });
    const [busyAt, againAt] = musicBrainzSearches.map((search) => search.at);
    expect(againAt! - busyAt!).toBeGreaterThanOrEqual(GAP_MS);
  });

  it("fails after a second busy answer, and isn't tried a third time", async () => {
    musicBrainzSearchAnswers(() => BUSY);
    expect(await askFirst()).toEqual({ kind: "failed", error: "MusicBrainz answered 503", calls: 2 });
    expect(musicBrainzSearches).toHaveLength(2);
  });

  it("fails without a second try when the search fails another way", async () => {
    musicBrainzSearchAnswers(() => ({ status: 500 }));
    expect(await askFirst()).toEqual({ kind: "failed", error: "MusicBrainz answered 500", calls: 1 });
    expect(musicBrainzSearches).toHaveLength(1);
  });
});

describe("a line whose try fails before the finder is called", () => {
  it("waits the gap before the next try", async () => {
    const askedAt: number[] = [];
    const fake = addQueuedFinder("gapped", {
      queued: { gapMs: 300, tries: 2 },
      answer: () => {
        askedAt.push(Date.now());
        return [];
      },
    });
    const { id } = await seed();
    // The line's store reads every finder's music apps as it is built, inside the try: the first read fails.
    Object.defineProperty(fake.finder, "musicApps", {
      get: inTurn(
        () => {
          throw new Error("the bop can't be read");
        },
        () => ["youtube"],
      ),
    });
    const queuedAt = Date.now();
    await enqueue(id, "gapped");
    await linesDrained();

    expect(askedAt).toHaveLength(1);
    expect(askedAt[0]! - queuedAt).toBeGreaterThanOrEqual(300);
  });
});

describe("a line whose finder does I/O before its first request", () => {
  const OWN_GAP_MS = 300;
  // Long enough that the next turn's own I/O (the alarm, reading the bop) can't make up for it.
  const SLOW_START_MS = 250;
  const slowStart = () => scheduler.wait(SLOW_START_MS);

  it("sends no two requests closer than its gap", async () => {
    // Only the first turn is slow to start: its request comes late, the next one at once.
    const start = inTurn(slowStart, () => Promise.resolve());
    addQueuedFinder("slow-start", {
      queued: { gapMs: OWN_GAP_MS },
      answer: async (details, fetcher) => {
        await start();
        await fetcher(`https://musicbrainz.org/ws/2/isrc/${details.isrc}?fmt=json`);
        return [];
      },
    });
    const [rick, other] = [await seed(RICK), await seed(OTHER)];
    await enqueue(rick.id, "slow-start");
    await enqueue(other.id, "slow-start");
    await linesDrained();

    const [first, second] = musicBrainzCalls;
    expect(musicBrainzCalls).toHaveLength(2);
    expect(second!.at - first!.at).toBeGreaterThanOrEqual(OWN_GAP_MS);
  });

  it("tries a paste's busy call once more no sooner than its gap after the request", async () => {
    addQueuedFinder("slow-start", { queued: { gapMs: OWN_GAP_MS } });
    const answerInTurn = inTurn(
      async (fetcher: Fetcher): Promise<never> => {
        await slowStart();
        await fetcher("https://musicbrainz.org/ws/2/recording?query=busy");
        throw new AnsweredError("MusicBrainz", 503);
      },
      async (fetcher: Fetcher) => {
        await fetcher("https://musicbrainz.org/ws/2/recording?query=again");
        return [];
      },
    );
    addQueuedIsrcSource("slow-source", "slow-start", (_, fetcher) => answerInTurn(fetcher));
    const answer = await lineOf(env.LINES, "slow-start").askFirst("slow-source", RICK, Date.now() + 3000);

    expect(answer).toEqual({ kind: "answered", isrcs: [], calls: 2 });
    const [busy, again] = musicBrainzSearches;
    expect(again!.at - busy!.at).toBeGreaterThanOrEqual(OWN_GAP_MS);
  });
});

describe("a line whose finder needs a secret", () => {
  it("gives the finder its own secrets from the Worker's env", async () => {
    const fake = addQueuedFinder("keyed", { secrets: ["TEST_SECRET"] });
    const { id } = await seed();
    await enqueue(id, "keyed");
    await linesDrained();
    expect(fake.secretsGiven).toEqual([{ TEST_SECRET: "test-secret-value" }]);
  });
});

describe("a line whose finder's music app refuses a call for a reason that isn't the song's", () => {
  it("doesn't count it against the budget, and asks again on the bop's next look", async () => {
    const fake = addQueuedFinder("refused", {
      queued: { askAgainAfterMs: 60_000, perDay: 1 },
      answer: inTurn(
        () => {
          throw new NotAnswered("quota spent");
        },
        () => [youtube("searched")],
      ),
    });
    const { id } = await seed();
    await enqueue(id, "refused");
    await linesDrained();
    expect(await storedMatches(id)).toEqual({ spotify: "source" });

    expect(await enqueue(id, "refused")).toBe(true);
    await linesDrained();
    expect(fake.asked).toHaveLength(2);
    expect(await storedMatches(id)).toEqual({ spotify: "source", youtube: "fuzzy" });
  });
});

describe("a line with a day's budget", () => {
  it("makes no more calls in a day than the budget, and asks the finder's fallback after them", async () => {
    const fake = addQueuedFinder("budgeted", {
      queued: { perDay: 2 },
      answer: () => [youtube("searched")],
      fallback: () => [youtube("fellBack")],
    });
    const bops = [await seed(RICK), await seed(OTHER), await seed(THIRD)];
    for (const bop of bops) await enqueue(bop.id, "budgeted");
    await linesDrained();

    expect(fake.asked.map((details) => details.isrc)).toEqual(["GBARL0600786", "USQX91300809"]);
    expect(fake.askedOverBudget.map((details) => details.isrc)).toEqual(["NOAAA8500001"]);
    const links = await Promise.all(
      bops.map(
        async (bop) =>
          (await env.BOPS.getByName(bop.id).read())!.links.find((link) => link.musicApp === "youtube")?.trackId,
      ),
    );
    expect(links).toEqual(["searched", "searched", "fellBack"]);
  });

  it("makes no call at all once the budget is spent, for a finder with no fallback", async () => {
    const fake = addQueuedFinder("budgeted", { queued: { perDay: 1 }, answer: () => [youtube("searched")] });
    const [first, second] = [await seed(RICK), await seed(OTHER)];
    await enqueue(first.id, "budgeted");
    await enqueue(second.id, "budgeted");
    await linesDrained();

    expect(fake.asked).toHaveLength(1);
    expect(await storedMatches(first.id)).toEqual({ spotify: "source", youtube: "fuzzy" });
    expect(await storedMatches(second.id)).toEqual({ spotify: "source" });
  });

  it("counts every try against the budget", async () => {
    let calls = 0;
    addQueuedFinder("budgeted", {
      queued: { perDay: 2, tries: 3 },
      answer: () => {
        calls++;
        throw new Error("down");
      },
    });
    const { id } = await seed();
    await enqueue(id, "budgeted");
    await linesDrained();
    expect(calls).toBe(2);
  });
});
