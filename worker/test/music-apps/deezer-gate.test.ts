import { describe, expect, it } from "vitest";
import { deezerGate, watchDeezer, type DeezerGate } from "../../src/music-apps/deezer";
import notFoundJson from "../fixtures/deezer-notfound.json?raw";
import quotaJson from "../fixtures/deezer-quota.json?raw";
import trackJson from "../fixtures/deezer-track.json?raw";
import { recordedFetcher, type Recorded } from "../helpers";

const TRACK = "https://api.deezer.com/track/14408104";
const REFUSED: Recorded = { status: 429, body: '{"error":"too many requests"}' };

function sharedCache(): Cache {
  const stored = new Map<string, Response>();
  return {
    match: (key: string) => Promise.resolve(stored.get(key)?.clone()),
    put: (key: string, response: Response) => {
      stored.set(key, response);
      return Promise.resolve();
    },
  } as unknown as Cache;
}

const brokenCache = {
  match: () => Promise.reject(new Error("cache down")),
  put: () => Promise.reject(new Error("cache down")),
} as unknown as Cache;

/** One isolate's Worker-wide fetcher, watched; `clock` is the time in seconds. */
function isolate(routes: Record<string, Recorded | (() => Recorded)>, options: { cache?: Cache | null } = {}) {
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

describe("the Deezer throttle gate", () => {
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

  it("still lets every call through to Deezer while closed, and hands back Deezer's answer unchanged", async () => {
    let refuse = true;
    const { gate, now, calls, fetch } = isolate({ [TRACK]: () => (refuse ? REFUSED : { body: trackJson }) });
    const refused = await fetch(TRACK);
    expect(refused.status).toBe(429);
    refuse = false;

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

  it("shares the wait with other isolates in the data centre through the cache", async () => {
    const cache = sharedCache();
    const first = isolate({ [TRACK]: REFUSED }, { cache });
    const second = isolate({}, { cache });
    await first.fetch(TRACK);
    expect(await throttled(second.gate, second.now)).toBe(true);
    second.clock.seconds += 60;
    expect(await throttled(second.gate, second.now)).toBe(false);
  });

  it("never fails a call or a check because the shared cache is broken", async () => {
    const { gate, now, fetch } = isolate({ [TRACK]: REFUSED }, { cache: brokenCache });
    expect(await throttled(gate, now)).toBe(false);
    expect((await fetch(TRACK)).status).toBe(429);
    // The isolate's own memory still closed it.
    expect(await throttled(gate, now)).toBe(true);
  });
});
