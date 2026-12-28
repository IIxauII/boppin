import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { AnsweredError } from "../../src/http/errors";
import { lineOf } from "../../src/lines/line";
import { LineRows, MAX_WAITING } from "../../src/lines/line-rows";
import { musicBrainzFinder } from "../../src/music-apps/musicbrainz";
import type { Fetcher } from "../../src/lib/types";
import { foundLink, resetBops, storedMatches, storedTables, testBopStore } from "../bops";
import { inTurn, type Recorded } from "../helpers";
import isrcJson from "../fixtures/musicbrainz-isrc.json?raw";
import { addQueuedFinder, addQueuedIsrcSource, linesDrained } from "../lines";
import { musicBrainzAnswers, musicBrainzCalls, musicBrainzHeld, musicBrainzSearches } from "../musicbrainz";
import { BUSY, GAP_MS, enqueue, RICK, OTHER, youtube, seed } from "./line-setup";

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
});

const unknownIsrc = (): Recorded => ({ status: 404, body: "{}" });

describe("a busy answer in the MusicBrainz finder's line", () => {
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
});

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

describe("a bop that needs no answer by its turn in the line", () => {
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

describe("a line's waiting index and row cap", () => {
  it("indexes waiting rows by sequence number", async () => {
    const indexes = await runInDurableObject(lineOf(env.LINES, "musicbrainz"), (_, state) =>
      state.storage.sql
        .exec<{ readonly name: string }>("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'waiting'")
        .toArray()
        .map((row) => row.name),
    );
    expect(indexes).toContain("waiting_by_seq");
  });

  it("enforces maxWaiting for new bops while allowing already-queued bops and freeing slots on remove", async () => {
    const result = await runInDurableObject(lineOf(env.LINES, "capped"), (_, state) => {
      const rows = new LineRows(state);
      const first = rows.add("capped", "bop-1", 2);
      const second = rows.add("capped", "bop-2", 2);
      const third = rows.add("capped", "bop-3", 2);
      const duplicate = rows.add("capped", "bop-1", 2);
      rows.remove("bop-1");
      const afterRemove = rows.add("capped", "bop-3", 2);
      const head = rows.first();
      rows.remove("bop-2");
      rows.remove("bop-3");
      return { first, second, third, duplicate, afterRemove, head };
    });
    expect(result).toEqual({
      first: true,
      second: true,
      third: false,
      duplicate: true,
      afterRemove: true,
      head: { bopId: "bop-2", finder: "capped", tries: 0 },
    });
  });
});

describe("a line's waiting capacity on enqueue", () => {
  it("refuses new bops in enqueue once MAX_WAITING bops are waiting, while accepting already-queued bops", async () => {
    addQueuedFinder("full", { queued: { gapMs: 0 } });
    const line = lineOf(env.LINES, "full");
    await runInDurableObject(line, (_, state) => {
      state.storage.transactionSync(() => {
        for (let i = 0; i < MAX_WAITING; i++) {
          state.storage.sql.exec(
            "INSERT INTO waiting (bop_id, finder, tries, seq) VALUES (?, 'full', 0, ?)",
            `bop-${i}`,
            i + 1,
          );
        }
        // Keep the alarm from draining the synthetic rows while enqueue is checked.
        state.storage.sql.exec(
          "INSERT INTO clock (one, next_call_at) VALUES (1, ?) ON CONFLICT DO UPDATE SET next_call_at = excluded.next_call_at",
          Date.now() + 60_000,
        );
      });
    });
    expect(await enqueue("overflow", "full")).toBe(false);
    expect(await enqueue("bop-0", "full")).toBe(true);
    await runInDurableObject(line, async (_, state) => {
      state.storage.sql.exec("DELETE FROM waiting");
      await state.storage.deleteAlarm();
    });
  });
});
