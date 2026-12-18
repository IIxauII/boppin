import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { lineOf } from "../src/line";
import type { TrackMeta } from "../src/types";
import { resetBops } from "./bops";
import { inTurn } from "./helpers";
import { linesDrained } from "./lines";
import searchGotyeJson from "./fixtures/musicbrainz-search-gotye.json?raw";
import { musicBrainzCalls, musicBrainzHeld, musicBrainzSearchAnswers, musicBrainzSearches } from "./musicbrainz";
import { BUSY, GAP_MS, enqueue, RICK, OTHER, THIRD, seed } from "./line-bops";

beforeEach(resetBops);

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

describe("a paste's call waited for at the front of the MusicBrainz line", () => {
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
});

describe("the gaps around a paste's call at the front of the MusicBrainz line", () => {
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
});

describe("a paste's call at the front of the MusicBrainz line that fails", () => {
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
