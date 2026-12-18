import { describe, expect, it } from "vitest";
import { itunesGate } from "../../src/music-apps/itunes";
import type { SharedCache } from "../../src/types";
import searchJson from "../fixtures/itunes-search.json?raw";
import { BROKEN_CACHE, sharedCache, type Recorded } from "../helpers";
import { SOURCE, pasted, THROTTLED, apple, PAGES_ANSWER, itunesCalls } from "./apple";

describe("the iTunes throttle gate: which calls it stops", () => {
  it("skips the API entirely, on later looks too, once it has throttled", async () => {
    const { fake, look } = apple({ "https://itunes.apple.com/": THROTTLED, ...PAGES_ANSWER });
    expect(await look().findRealLink(SOURCE)).toMatchObject({ trackId: "1559523359" });
    expect(itunesCalls(fake.calls)).toBe(1);

    expect(await look().findRealLink(SOURCE)).toMatchObject({ trackId: "1559523359" });
    expect(await look().source(pasted("1559523359", "de"))).toMatchObject({
      meta: { title: "Never Gonna Give You Up" },
    });
    expect(itunesCalls(fake.calls)).toBe(1);
  });

  it("keeps asking the API after a failure that isn't a throttle", async () => {
    const { fake, look } = apple({ "https://itunes.apple.com/": { status: 500 }, ...PAGES_ANSWER });
    await look().findRealLink(SOURCE);
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(2);
  });

  it("reads the gate only when an iTunes call is about to happen", async () => {
    let clockReads = 0;
    let cacheReads = 0;
    const { cache } = sharedCache();
    const counted: SharedCache = { ...cache, match: (key) => (cacheReads++, cache.match(key)) };
    const { look } = apple(
      { "https://itunes.apple.com/search": { body: searchJson } },
      { gate: itunesGate(() => counted), now: () => (clockReads++, 1) },
    );
    const opened = look();
    expect([clockReads, cacheReads]).toEqual([0, 0]);
    await opened.findRealLink(SOURCE);
    expect([clockReads, cacheReads]).toEqual([1, 1]);
  });
});

describe("the iTunes throttle gate: how long it stays closed", () => {
  it.each([
    ["429", THROTTLED, 28],
    ["403", { status: 403 }, 60],
  ])("takes a %s from the API as a refusal that starts the back-off", async (_, refusal: Recorded, seconds) => {
    let time = 1;
    const { fake, logged, look } = apple(
      { "https://itunes.apple.com/": refusal, ...PAGES_ANSWER },
      { now: () => time },
    );
    expect(await look().findRealLink(SOURCE)).toMatchObject({ trackId: "1559523359" });
    expect(logged).toEqual([{ event: "itunes_throttled", retryAfterSeconds: seconds }]);
    time = 600_000;
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(1);
    time = 600_001;
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(2);
  });

  it("stays away for 600 s from each refusal's arrival, whatever Retry-After says", async () => {
    let time = 0;
    // Each refusal takes 10 s to arrive, so the back-off runs from its answer, not from the check before it.
    const refusedSlowly = () => ((time += 10_000), THROTTLED);
    const { fake, look } = apple({ "https://itunes.apple.com/": refusedSlowly, ...PAGES_ANSWER }, { now: () => time });
    await look().findRealLink(SOURCE);
    time = 609_999;
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(1);

    // Open again, refused again: the new back-off runs from this refusal, not the first.
    time = 610_000;
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(2);
    time = 1_219_999;
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(2);
    time = 1_220_000;
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(3);
  });
});

describe("the iTunes throttle gate: shared with other isolates", () => {
  it("shares the throttle with other isolates through the cache, so they skip the API too", async () => {
    const { cache, stored } = sharedCache();
    const routes = { "https://itunes.apple.com/": THROTTLED, ...PAGES_ANSWER };
    const isolateA = apple(routes, { gate: itunesGate(() => cache) });
    await isolateA.look().findRealLink(SOURCE);
    expect(itunesCalls(isolateA.fake.calls)).toBe(1);
    expect(stored.size).toBe(1);

    const isolateB = apple(routes, { gate: itunesGate(() => cache) });
    expect(await isolateB.look().findRealLink(SOURCE)).toMatchObject({ trackId: "1559523359" });
    expect(itunesCalls(isolateB.fake.calls)).toBe(0);
  });

  it("never fails a look because the shared cache is broken", async () => {
    const { fake, look } = apple(
      { "https://itunes.apple.com/": THROTTLED, ...PAGES_ANSWER },
      { gate: itunesGate(() => BROKEN_CACHE) },
    );
    expect(await look().findRealLink(SOURCE)).toMatchObject({ trackId: "1559523359" });
    // The isolate's own memory still closed the gate.
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(1);
  });
});
