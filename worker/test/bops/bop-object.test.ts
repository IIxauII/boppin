import { runDurableObjectAlarm } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import type { LiveMessage } from "@boppin/bop";
import type { QueuedPlan } from "../../src/bops/bop-rows";
import { resetBops } from "../bops";
import { APPLE, connect, details, lock, LOOK, object, recording, settle, SPOTIFY, t0 } from "./bop-object-setup";

beforeEach(resetBops);

describe("a look's lock", () => {
  it("lets one look start, and no second one while it runs", async () => {
    await object().record(recording(), [SPOTIFY], null);
    expect(await object().startLook(t0(), t0() + LOOK)).toBe(true);
    expect(await object().startLook(t0() + 1000, t0() + 1000 + LOOK)).toBe(false);
    expect((await object().read())?.lookUntil).toBe(t0() + LOOK);
  });

  it("starts one look for 20 at the same moment", async () => {
    await object().record(recording(), [SPOTIFY], null);
    const started = await Promise.all(Array.from({ length: 20 }, () => object().startLook(t0(), t0() + LOOK)));
    expect(started.filter(Boolean)).toHaveLength(1);
  });

  it("can start with the bop's first record, but not on a join while another look runs", async () => {
    expect(await object().record(recording(), [SPOTIFY], lock(t0()))).toMatchObject({ joined: false, started: true });
    expect(await object().record(recording(), [APPLE], lock(t0() + 1))).toMatchObject({
      joined: true,
      started: false,
    });
  });

  it("starts nothing for an ID with no bop", async () => {
    expect(await object().startLook(t0(), t0() + LOOK)).toBe(false);
  });
});

describe("a look's lock freeing itself", () => {
  it("frees itself once its time is up, if the look never ended", async () => {
    await object().record(recording(), [SPOTIFY], null);
    expect(await object().startLook(t0(), t0() + LOOK)).toBe(true);
    expect(await object().startLook(t0() + LOOK, t0() + 2 * LOOK)).toBe(true);
  });

  it("frees itself when the look ends", async () => {
    await object().record(recording(), [SPOTIFY], lock(t0()));
    await object().finishLook(details(), [], t0() + LOOK);
    expect((await object().read())?.lookUntil).toBeNull();
    expect(await object().startLook(t0() + 1000, t0() + 1000 + LOOK)).toBe(true);
  });

  it("frees itself once every queued finder has answered, when their answers come at the same moment", async () => {
    const finders = Array.from({ length: 8 }, (_, i): QueuedPlan => ({ finder: `finder${i}`, musicApps: ["youtube"] }));
    await object().record(recording(), [SPOTIFY], null);
    // An answer undone by another shows only in some rounds.
    for (let round = 0; round < 20; round++) {
      const lockUntil = t0() + LOOK + round;
      expect(await object().startLook(t0(), lockUntil)).toBe(true);
      await object().finishLook(details(), [], lockUntil, { until: t0() + 30_000 + round, finders });
      await Promise.all(finders.map(({ finder }) => object().queuedAnswered(finder, [], null, [])));
      expect((await object().read())?.lookUntil).toBeNull();
    }
  });
});

describe("a look's lock and when the bop was last checked", () => {
  it("takes no lock for a paste whose bop, once joined, has a real link for every music app the look is for", async () => {
    await object().record(recording(), [SPOTIFY, APPLE], null);
    expect(await object().record(recording(), [SPOTIFY], lock(t0()))).toMatchObject({ joined: true, started: false });
    expect((await object().read())?.lookUntil).toBeNull();
  });

  it("takes the lock on a join only when the bop was last checked by the time the look names", async () => {
    await object().record(recording(), [SPOTIFY], null);
    expect(await object().record(recording(), [SPOTIFY], lock(t0() + 1000, t0() - 1))).toMatchObject({
      joined: true,
      started: false,
    });
    expect((await object().read())?.lookUntil).toBeNull();
    expect(await object().record(recording(), [SPOTIFY], lock(t0() + 1000, t0()))).toMatchObject({
      joined: true,
      started: true,
    });
  });

  it("takes the lock with the bop's first record whatever time the look names", async () => {
    expect(await object().record(recording(), [SPOTIFY], lock(t0(), t0() - 1))).toMatchObject({
      joined: false,
      started: true,
    });
  });
});

describe("an open bop page's socket", () => {
  it("gets the bop's real links, then each real link as it is found, then done", async () => {
    await object().record(recording(), [SPOTIFY], lock(t0()));
    const page = await connect();
    await settle();
    expect(page.messages).toEqual<LiveMessage[]>([{ type: "snapshot", links: [{ id: "spotify", url: SPOTIFY.url }] }]);

    await object().found([APPLE]);
    await settle();
    expect(page.messages.at(-1)).toEqual<LiveMessage>({ type: "link", links: [{ id: "apple", url: APPLE.url }] });

    await object().finishLook(details(), [APPLE], t0() + LOOK);
    await page.closed;
    expect(page.messages.at(-1)).toEqual<LiveMessage>({ type: "done" });
    expect(page.messages).toHaveLength(3);
  });

  it("reaches every page connected to the bop", async () => {
    await object().record(recording(), [SPOTIFY], lock(t0()));
    const pages = await Promise.all([connect(), connect(), connect()]);
    await object().finishLook(details(), [APPLE], t0() + LOOK);
    await Promise.all(pages.map((page) => page.closed));
    for (const page of pages) {
      expect(page.messages.slice(1)).toEqual<LiveMessage[]>([
        { type: "link", links: [{ id: "apple", url: APPLE.url }] },
        { type: "done" },
      ]);
    }
  });

  it("sends a found link only once, and nothing for a link that was already real", async () => {
    await object().record(recording(), [SPOTIFY], lock(t0()));
    const page = await connect();
    await object().found([
      APPLE,
      { ...SPOTIFY, trackId: "other", url: "https://open.spotify.com/track/other", match: "isrc" },
    ]);
    await object().finishLook(details(), [APPLE], t0() + LOOK);
    await page.closed;
    expect(page.messages.slice(1)).toEqual<LiveMessage[]>([
      { type: "link", links: [{ id: "apple", url: APPLE.url }] },
      { type: "done" },
    ]);
  });
});

describe("a socket no look sends links to", () => {
  it("gets the snapshot and done at once when no look is running", async () => {
    await object().record(recording(), [SPOTIFY], null);
    const page = await connect();
    await page.closed;
    expect(page.messages).toEqual<LiveMessage[]>([
      { type: "snapshot", links: [{ id: "spotify", url: SPOTIFY.url }] },
      { type: "done" },
    ]);
  });

  it("gets done when the look's time runs out before it ended", async () => {
    await object().record(recording(), [SPOTIFY], lock(t0()));
    const page = await connect();
    expect(await runDurableObjectAlarm(object())).toBe(true);
    await page.closed;
    expect(page.messages.at(-1)).toEqual<LiveMessage>({ type: "done" });
    expect((await object().read())?.lookUntil).toBeNull();
  });

  it("is refused for an ID with no bop, and for a request that isn't a socket", async () => {
    const none = await object().fetch(
      new Request(`https://boppin.test/api/v1/bops/${recording().id}/live`, { headers: { Upgrade: "websocket" } }),
    );
    expect(none.status).toBe(404);
    await object().record(recording(), [SPOTIFY], null);
    const plain = await object().fetch(new Request(`https://boppin.test/api/v1/bops/${recording().id}/live`));
    expect(plain.status).toBe(426);
    expect(plain.headers.get("Upgrade")).toBe("websocket");
  });
});
