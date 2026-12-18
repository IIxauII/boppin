import { runDurableObjectAlarm } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { LiveMessage, MusicAppLink, Recording } from "@boppin/bop";
import type { QueuedPlan } from "../src/bop-rows";
import { listenTo, resetBops } from "./bops";

beforeEach(resetBops);

const T0 = Date.now();
const LOOK = 35_000;
const RECORDING: Recording = {
  id: "Ab3dE9xZ",
  isrc: "GBARL0600786",
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 213_573,
  artworkUrl: null,
  createdAt: T0,
  checkedAt: T0,
};
const SPOTIFY: MusicAppLink = {
  musicApp: "spotify",
  trackId: "4uLU6hMCjMI75M1A2tKUQC",
  url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  match: "source",
};
const APPLE: MusicAppLink = {
  musicApp: "apple",
  trackId: "1559885421",
  url: "https://music.apple.com/de/album/x/1559885420?i=1559885421",
  match: "fuzzy",
};

const object = () => env.BOPS.getByName(RECORDING.id);

/** A paste's look, wanted while Apple has no real link. A bop it joins is due unless `dueIfCheckedBy` says otherwise. */
const lock = (now: number, dueIfCheckedBy = now) => ({
  now,
  until: now + LOOK,
  forMusicApps: ["apple" as const],
  dueIfCheckedBy,
});

describe("a look's lock", () => {
  it("lets one look start, and no second one while it runs", async () => {
    await object().record(RECORDING, [SPOTIFY], null);
    expect(await object().startLook(T0, T0 + LOOK)).toBe(true);
    expect(await object().startLook(T0 + 1000, T0 + 1000 + LOOK)).toBe(false);
    expect((await object().read())?.lookUntil).toBe(T0 + LOOK);
  });

  it("starts one look for 20 at the same moment", async () => {
    await object().record(RECORDING, [SPOTIFY], null);
    const started = await Promise.all(Array.from({ length: 20 }, () => object().startLook(T0, T0 + LOOK)));
    expect(started.filter(Boolean)).toHaveLength(1);
  });

  it("can start with the bop's first record, but not on a join while another look runs", async () => {
    expect(await object().record(RECORDING, [SPOTIFY], lock(T0))).toMatchObject({ joined: false, started: true });
    expect(await object().record(RECORDING, [APPLE], lock(T0 + 1))).toMatchObject({ joined: true, started: false });
  });

  it("starts nothing for an ID with no bop", async () => {
    expect(await object().startLook(T0, T0 + LOOK)).toBe(false);
  });
});

const { id: _id, createdAt: _createdAt, ...DETAILS } = RECORDING;

describe("a look's lock freeing itself", () => {
  it("frees itself once its time is up, if the look never ended", async () => {
    await object().record(RECORDING, [SPOTIFY], null);
    expect(await object().startLook(T0, T0 + LOOK)).toBe(true);
    expect(await object().startLook(T0 + LOOK, T0 + 2 * LOOK)).toBe(true);
  });

  it("frees itself when the look ends", async () => {
    await object().record(RECORDING, [SPOTIFY], lock(T0));
    await object().finishLook(DETAILS, []);
    expect((await object().read())?.lookUntil).toBeNull();
    expect(await object().startLook(T0 + 1000, T0 + 1000 + LOOK)).toBe(true);
  });

  it("frees itself once every queued finder has answered, when their answers come at the same moment", async () => {
    const finders = Array.from({ length: 8 }, (_, i): QueuedPlan => ({ finder: `finder${i}`, musicApps: ["youtube"] }));
    await object().record(RECORDING, [SPOTIFY], lock(T0));
    // An answer undone by another shows only in some rounds.
    for (let round = 0; round < 20; round++) {
      await object().finishLook(DETAILS, [], { until: T0 + 30_000 + round, finders });
      await Promise.all(finders.map(({ finder }) => object().queuedAnswered(finder, [], null, [])));
      expect((await object().read())?.lookUntil).toBeNull();
    }
  });
});

describe("a look's lock and when the bop was last checked", () => {
  it("takes no lock for a paste whose bop, once joined, has a real link for every music app the look is for", async () => {
    await object().record(RECORDING, [SPOTIFY, APPLE], null);
    expect(await object().record(RECORDING, [SPOTIFY], lock(T0))).toMatchObject({ joined: true, started: false });
    expect((await object().read())?.lookUntil).toBeNull();
  });

  it("takes the lock on a join only when the bop was last checked by the time the look names", async () => {
    await object().record(RECORDING, [SPOTIFY], null);
    expect(await object().record(RECORDING, [SPOTIFY], lock(T0 + 1000, T0 - 1))).toMatchObject({
      joined: true,
      started: false,
    });
    expect((await object().read())?.lookUntil).toBeNull();
    expect(await object().record(RECORDING, [SPOTIFY], lock(T0 + 1000, T0))).toMatchObject({
      joined: true,
      started: true,
    });
  });

  it("takes the lock with the bop's first record whatever time the look names", async () => {
    expect(await object().record(RECORDING, [SPOTIFY], lock(T0, T0 - 1))).toMatchObject({
      joined: false,
      started: true,
    });
  });
});

/** A bop page's socket: every message it got, and whether the object closed it. */
async function connect(): Promise<{ readonly messages: readonly unknown[]; readonly closed: Promise<void> }> {
  const response = await object().fetch(
    new Request(`https://boppin.test/s/${RECORDING.id}/live`, { headers: { Upgrade: "websocket" } }),
  );
  expect(response.status).toBe(101);
  return listenTo(response.webSocket!);
}

/** Lets the object's sends reach the socket. */
const settle = () => scheduler.wait(20);

describe("an open bop page's socket", () => {
  it("gets the bop's real links, then each real link as it is found, then done", async () => {
    await object().record(RECORDING, [SPOTIFY], lock(T0));
    const page = await connect();
    await settle();
    expect(page.messages).toEqual<LiveMessage[]>([
      { type: "snapshot", links: [{ musicApp: "spotify", url: SPOTIFY.url }] },
    ]);

    await object().found([APPLE]);
    await settle();
    expect(page.messages.at(-1)).toEqual<LiveMessage>({ type: "link", links: [{ musicApp: "apple", url: APPLE.url }] });

    await object().finishLook(DETAILS, [APPLE]);
    await page.closed;
    expect(page.messages.at(-1)).toEqual<LiveMessage>({ type: "done" });
    expect(page.messages).toHaveLength(3);
  });

  it("reaches every page connected to the bop", async () => {
    await object().record(RECORDING, [SPOTIFY], lock(T0));
    const pages = await Promise.all([connect(), connect(), connect()]);
    await object().finishLook(DETAILS, [APPLE]);
    await Promise.all(pages.map((page) => page.closed));
    for (const page of pages) {
      expect(page.messages.slice(1)).toEqual<LiveMessage[]>([
        { type: "link", links: [{ musicApp: "apple", url: APPLE.url }] },
        { type: "done" },
      ]);
    }
  });

  it("sends a found link only once, and nothing for a link that was already real", async () => {
    await object().record(RECORDING, [SPOTIFY], lock(T0));
    const page = await connect();
    await object().found([
      APPLE,
      { ...SPOTIFY, trackId: "other", url: "https://open.spotify.com/track/other", match: "isrc" },
    ]);
    await object().finishLook(DETAILS, [APPLE]);
    await page.closed;
    expect(page.messages.slice(1)).toEqual<LiveMessage[]>([
      { type: "link", links: [{ musicApp: "apple", url: APPLE.url }] },
      { type: "done" },
    ]);
  });
});

describe("a socket no look sends links to", () => {
  it("gets the snapshot and done at once when no look is running", async () => {
    await object().record(RECORDING, [SPOTIFY], null);
    const page = await connect();
    await page.closed;
    expect(page.messages).toEqual<LiveMessage[]>([
      { type: "snapshot", links: [{ musicApp: "spotify", url: SPOTIFY.url }] },
      { type: "done" },
    ]);
  });

  it("gets done when the look's time runs out before it ended", async () => {
    await object().record(RECORDING, [SPOTIFY], lock(T0));
    const page = await connect();
    expect(await runDurableObjectAlarm(object())).toBe(true);
    await page.closed;
    expect(page.messages.at(-1)).toEqual<LiveMessage>({ type: "done" });
    expect((await object().read())?.lookUntil).toBeNull();
  });

  it("is refused for an ID with no bop, and for a request that isn't a socket", async () => {
    const none = await object().fetch(
      new Request(`https://boppin.test/s/${RECORDING.id}/live`, { headers: { Upgrade: "websocket" } }),
    );
    expect(none.status).toBe(404);
    await object().record(RECORDING, [SPOTIFY], null);
    expect((await object().fetch(new Request(`https://boppin.test/s/${RECORDING.id}/live`))).status).toBe(426);
  });
});
