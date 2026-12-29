import { describe, expect, it } from "vitest";
import { deezerGate, watchDeezer, type DeezerGate } from "../../src/music-apps/deezer";
import type { SharedCache } from "../../src/lib/types";
import notFoundJson from "../fixtures/deezer-notfound.json?raw";
import quotaJson from "../fixtures/deezer-quota.json?raw";
import trackJson from "../fixtures/deezer-track.json?raw";
import {
  BROKEN_CACHE,
  inTurn,
  recordedFetcher,
  sharedCache,
  trackedBody,
  type Recorded,
  type Routes,
} from "../helpers";

const TRACK = "https://api.deezer.com/track/14408104";

const FIXED_NOW = () => 1000 * 1000;

const REFUSED: Recorded = { status: 429, body: '{"error":"too many requests"}' };

function isolate(routes: Routes, options: { readonly cache?: SharedCache | null } = {}) {
  const clock = { seconds: 1000 };
  const now = () => clock.seconds * 1000;
  const gate = deezerGate(() => options.cache ?? null);
  const fake = recordedFetcher(routes);
  const logged: Array<Record<string, unknown>> = [];
  return {
    clock,
    now,
    gate,
    logged,
    calls: fake.calls,
    fetch: watchDeezer(fake.fetch, gate, { now, log: (entry) => void logged.push(entry) }),
  };
}

const throttled = (gate: DeezerGate, now: () => number) => gate.throttled(now());

describe("the Deezer throttle gate: how long it stays closed", () => {
  it("is open until Deezer refuses a call", async () => {
    const { gate, now, fetch } = isolate({ [TRACK]: { body: trackJson } });
    expect(await throttled(gate, now)).toBe(false);
    await fetch(TRACK);
    expect(await throttled(gate, now)).toBe(false);
  });

  it("stays closed for Deezer's Retry-After after a 429, then opens", async () => {
    const { gate, now, clock, fetch, logged } = isolate({ [TRACK]: { ...REFUSED, headers: { "Retry-After": "30" } } });
    await fetch(TRACK);
    expect(logged).toEqual([{ event: "deezer_throttled", refusal: "429", retryAfterSeconds: 30 }]);
    clock.seconds += 29;
    expect(await throttled(gate, now)).toBe(true);
    clock.seconds += 1;
    expect(await throttled(gate, now)).toBe(false);
  });

  it("waits 60 seconds when Deezer gives no Retry-After", async () => {
    const { gate, now, clock, fetch } = isolate({ [TRACK]: REFUSED });
    await fetch(TRACK);
    clock.seconds += 59;
    expect(await throttled(gate, now)).toBe(true);
    clock.seconds += 1;
    expect(await throttled(gate, now)).toBe(false);
  });

  it("starts the wait again with each refusal", async () => {
    const { gate, now, clock, fetch } = isolate({ [TRACK]: REFUSED });
    await fetch(TRACK);
    clock.seconds += 50;
    await fetch(TRACK);
    clock.seconds += 59;
    expect(await throttled(gate, now)).toBe(true);
    clock.seconds += 1;
    expect(await throttled(gate, now)).toBe(false);
  });
});

describe("the Deezer throttle gate: the answers it watches", () => {
  it("still lets every call through to Deezer while closed, and hands back Deezer's answer unchanged", async () => {
    const { gate, now, calls, fetch } = isolate({
      [TRACK]: inTurn(
        () => REFUSED,
        () => ({ body: trackJson }),
      ),
    });
    const refused = await fetch(TRACK);
    expect(refused.status).toBe(429);

    const answered = await fetch(TRACK);

    expect(calls).toEqual([TRACK, TRACK]);
    expect(answered.status).toBe(200);
    expect(await answered.text()).toBe(trackJson);
    expect(await throttled(gate, now)).toBe(true);
  });

  it("stays closed for 60 seconds after Deezer's quota error, which comes as a 200, and hands the caller the whole answer", async () => {
    const { gate, now, clock, fetch, logged } = isolate({ [TRACK]: { body: quotaJson } });

    const answered = await fetch(TRACK);

    expect(await answered.text()).toBe(quotaJson);
    expect(logged).toEqual([{ event: "deezer_throttled", refusal: "quota", retryAfterSeconds: 60 }]);
    clock.seconds += 59;
    expect(await throttled(gate, now)).toBe(true);
    clock.seconds += 1;
    expect(await throttled(gate, now)).toBe(false);
  });

  it("stays open on Deezer's other errors", async () => {
    const { gate, now, fetch } = isolate({ [TRACK]: { body: notFoundJson } });
    expect(await (await fetch(TRACK)).text()).toBe(notFoundJson);
    expect(await throttled(gate, now)).toBe(false);
  });

  it("ignores another music app's 429", async () => {
    const { gate, now, fetch } = isolate({ "https://itunes.apple.com/": REFUSED });
    await fetch("https://itunes.apple.com/search?term=x");
    expect(await throttled(gate, now)).toBe(false);
  });
});

describe("the Deezer throttle gate: streamed quota answers", () => {
  it("catches a quota error split across multiple chunks and hands the caller the whole answer", async () => {
    const gate = deezerGate(() => null);
    const logged: Array<Record<string, unknown>> = [];
    const chunks = ["", quotaJson.slice(0, 5), quotaJson.slice(5, 30), quotaJson.slice(30)];
    const fetch = watchDeezer(() => Promise.resolve(new Response(trackedBody(chunks).stream, { status: 200 })), gate, {
      now: FIXED_NOW,
      log: (entry) => void logged.push(entry),
    });

    const answered = await fetch(TRACK);

    expect(await answered.text()).toBe(quotaJson);
    expect(logged).toEqual([{ event: "deezer_throttled", refusal: "quota", retryAfterSeconds: 60 }]);
    expect(await throttled(gate, FIXED_NOW)).toBe(true);
  });

  it("stays open on a multi-chunk non-JSON body or a body past the quota size limit", async () => {
    for (const chunks of [
      ["<html>", "not json</html>"],
      ['{"data":"', "a".repeat(520), '"}'],
    ]) {
      const gate = deezerGate(() => null);
      const fetch = watchDeezer(
        () => Promise.resolve(new Response(trackedBody(chunks).stream, { status: 200 })),
        gate,
        { now: FIXED_NOW, log: () => {} },
      );

      const answered = await fetch(TRACK);

      expect(await answered.text()).toBe(chunks.join(""));
      expect(await throttled(gate, FIXED_NOW)).toBe(false);
    }
  });
});

describe("the Deezer throttle gate: shared with other isolates", () => {
  it("shares the wait with other isolates in the data centre through the cache", async () => {
    const { cache } = sharedCache();
    const first = isolate({ [TRACK]: REFUSED }, { cache });
    const second = isolate({}, { cache });
    await first.fetch(TRACK);
    expect(await throttled(second.gate, second.now)).toBe(true);
    second.clock.seconds += 60;
    expect(await throttled(second.gate, second.now)).toBe(false);
  });

  it("never fails a call or a check because the shared cache is broken", async () => {
    const { gate, now, fetch } = isolate({ [TRACK]: REFUSED }, { cache: BROKEN_CACHE });
    expect(await throttled(gate, now)).toBe(false);
    expect((await fetch(TRACK)).status).toBe(429);
    expect(await throttled(gate, now)).toBe(true);
  });
});
