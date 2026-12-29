import { beforeEach, describe, expect, it } from "vitest";
import { failWrites, resetBops, testBopStore, testStart } from "../bops";
import { textWith } from "../matchers";
import { DAY, RICK, SPOTIFY, DEEZER, APPLE, deezerDetails, look, NOTHING } from "./bop-store-setup";

beforeEach(resetBops);

describe("a re-check that can't be written", () => {
  it("changes nothing when the link write fails: the details and checked_at stay as they were", async () => {
    let clock = testStart();
    const store = testBopStore(() => clock);
    const { bop, lockUntil } = await store.recordPaste(look({ links: [DEEZER] }));
    clock = testStart() + DAY;

    const restore = await failWrites({ bop: bop.recording.id, table: "link" }, "INSERT");
    try {
      const recheck = store.recordLook({
        bop,
        source: { ...RICK, album: "Read again" },
        links: [APPLE],
        details: {},
        failed: false,
        lockUntil: lockUntil!,
      });
      await expect(recheck).rejects.toThrow("the store is down");
    } finally {
      await restore();
    }
    expect(await store.find({ id: bop.recording.id })).toEqual(bop);
  });

  it("fails on any other D1 error while filling the ISRC, so the next re-check can still fill it", async () => {
    let clock = testStart();
    const store = testBopStore(() => clock);
    const { bop, lockUntil } = await store.recordPaste(
      look({ source: { meta: { ...RICK, isrc: null }, link: SPOTIFY }, ...NOTHING }),
    );
    clock = testStart() + DAY;
    const found = {
      links: [DEEZER],
      details: deezerDetails({ isrc: "USXXX2600001" }),
      failed: false,
      lockUntil: lockUntil!,
    };

    const restore = await failWrites({ index: "bop_by_isrc" }, "INSERT");
    try {
      await expect(store.recordLook({ bop, source: null, ...found })).rejects.toThrow("the store is down");
    } finally {
      await restore();
    }
    expect(await store.find({ id: bop.recording.id })).toEqual(bop);

    const after = await store.recordLook({ bop, source: null, ...found });
    expect(after?.recording).toMatchObject({ isrc: "USXXX2600001", checkedAt: testStart() + DAY });
  });
});

describe("an ISRC claimed but not stored", () => {
  it("is filled in by the next paste that joins the bop with it, after a re-check claimed it and failed to store it", async () => {
    let clock = testStart();
    const store = testBopStore(() => clock);
    const { bop, lockUntil } = await store.recordPaste(
      look({ source: { meta: { ...RICK, isrc: null }, link: SPOTIFY }, ...NOTHING }),
    );
    clock = testStart() + DAY;

    const restore = await failWrites({ bop: bop.recording.id, table: "bop" }, "UPDATE");
    try {
      await expect(
        store.recordLook({
          bop,
          source: null,
          links: [DEEZER],
          details: deezerDetails(),
          failed: false,
          lockUntil: lockUntil!,
        }),
      ).rejects.toThrow("the store is down");
    } finally {
      await restore();
    }
    expect((await store.find({ id: bop.recording.id }))?.recording.isrc).toBeNull();

    const fromDeezer = await store.recordPaste(
      look({ source: { meta: RICK, link: { ...DEEZER, match: "source" } }, ...NOTHING, pastedLinks: [DEEZER.url] }),
    );
    expect(fromDeezer).toMatchObject({
      joined: true,
      bop: { recording: { id: bop.recording.id, isrc: "GBARL0600786" } },
    });
    expect((await store.find({ isrcs: ["GBARL0600786"] }))?.recording.isrc).toBe("GBARL0600786");
  });
});

function loggedStore(now: () => number = testStart) {
  const logged: Record<string, unknown>[] = [];
  return { store: testBopStore(now, (entry) => void logged.push(entry)), logged };
}

describe("a paste's or a find's track or pasted-link row that can't be written", () => {
  it("still gives the paste its bop, found by its ISRC, and logs the failed write", async () => {
    const { store, logged } = loggedStore();
    const restore = await failWrites({ index: "bop_by_track" }, "INSERT");
    let recorded;
    try {
      recorded = await store.recordPaste(look({ links: [DEEZER] }));
    } finally {
      await restore();
    }
    expect(recorded.joined).toBe(false);
    expect(await store.find({ isrcs: [RICK.isrc!] })).toEqual(recorded.bop);
    expect(logged).toEqual([
      {
        event: "index_write_failed",
        id: recorded.bop.recording.id,
        error: textWith("the store is down"),
      },
    ]);
  });

  it("still gives a find its bop, and logs the failed write", async () => {
    const { store, logged } = loggedStore();
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    const restore = await failWrites({ index: "bop_by_pasted_link" }, "INSERT");
    let found;
    try {
      found = await store.find({ track: { musicApp: "deezer", trackId: DEEZER.trackId! } }, [DEEZER.url]);
    } finally {
      await restore();
    }
    expect(found).toEqual(bop);
    expect(await store.find({ isrcs: [RICK.isrc!] })).toEqual(bop);
    expect(logged).toEqual([
      { event: "index_write_failed", id: bop.recording.id, error: textWith("the store is down") },
    ]);
  });
});

describe("a re-check's track row that can't be written", () => {
  it("still stores and gives a re-check's new links, and logs the failed write", async () => {
    let clock = testStart();
    const { store, logged } = loggedStore(() => clock);
    const { bop, lockUntil } = await store.recordPaste(look({ links: [] }));
    clock = testStart() + DAY;
    const restore = await failWrites({ index: "bop_by_track" }, "INSERT");
    let after;
    try {
      after = await store.recordLook({
        bop,
        source: null,
        links: [DEEZER],
        details: deezerDetails(),
        failed: false,
        lockUntil: lockUntil!,
      });
    } finally {
      await restore();
    }
    expect(after?.links.find((link) => link.musicApp === "deezer")).toEqual(DEEZER);
    expect(after?.recording.checkedAt).toBe(testStart() + DAY);
    expect(await store.find({ isrcs: [RICK.isrc!] })).toEqual(after);
    expect(logged).toEqual([
      { event: "index_write_failed", id: bop.recording.id, error: textWith("the store is down") },
    ]);
  });
});
