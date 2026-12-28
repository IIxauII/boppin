import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { LiveMessage, MusicAppLink, Recording } from "@boppin/bop";
import { MAX_SOCKETS } from "../../src/bops/bop-object";
import { listenTo, resetBops } from "../bops";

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

const { id: _id, createdAt: _createdAt, ...DETAILS } = RECORDING;

const object = () => env.BOPS.getByName(RECORDING.id);

const lock = (now: number, dueIfCheckedBy = now) => ({
  now,
  until: now + LOOK,
  forMusicApps: ["apple" as const],
  dueIfCheckedBy,
});

const liveRequest = () =>
  new Request(`https://boppin.test/api/v1/bops/${RECORDING.id}/live`, { headers: { Upgrade: "websocket" } });

async function connect(): Promise<{ readonly messages: readonly unknown[]; readonly closed: Promise<void> }> {
  const response = await object().fetch(liveRequest());
  expect(response.status).toBe(101);
  return listenTo(response.webSocket!);
}

const settle = () => scheduler.wait(20);

describe("a look's lock ownership", () => {
  it("ignores a late finishLook whose lock another look took, while keeping its found links", async () => {
    await object().record(RECORDING, [SPOTIFY], lock(T0));
    const newerUntil = T0 + 2 * LOOK;
    expect(await object().startLook(T0 + LOOK, newerUntil)).toBe(true);
    const page = await connect();
    await settle();

    const stale = await object().finishLook(DETAILS, [APPLE], T0 + LOOK, {
      until: T0 + LOOK + 30_000,
      finders: [{ finder: "musicbrainz", musicApps: ["youtube"] }],
    });
    expect(stale?.queued).toEqual([]);
    expect((await object().read())?.lookUntil).toBe(newerUntil);
    expect(await runInDurableObject(object(), (_, state) => state.storage.get("queuedWait"))).toBeUndefined();
    await settle();
    expect(page.messages).toEqual<LiveMessage[]>([
      { type: "snapshot", links: [{ id: "spotify", url: SPOTIFY.url }] },
      { type: "link", links: [{ id: "apple", url: APPLE.url }] },
    ]);

    await object().finishLook(DETAILS, [], newerUntil);
    await page.closed;
    expect(page.messages.at(-1)).toEqual<LiveMessage>({ type: "done" });
    expect((await object().read())?.lookUntil).toBeNull();
  });
});

describe("clearing stale queuedWait", () => {
  it("clears stale queuedWait when finishLook ends with nothing queued", async () => {
    await object().record(RECORDING, [SPOTIFY], lock(T0));
    await runInDurableObject(object(), (_, state) =>
      state.storage.put("queuedWait", { until: T0 + 10_000, finders: ["musicbrainz"] }),
    );
    await object().finishLook(DETAILS, [], T0 + LOOK);
    expect(await runInDurableObject(object(), (_, state) => state.storage.get("queuedWait"))).toBeUndefined();
    expect((await object().read())?.lookUntil).toBeNull();
  });

  it("clears stale queuedWait when a new lock supersedes an overdue alarm", async () => {
    await object().record(RECORDING, [SPOTIFY], lock(T0));
    await object().finishLook(DETAILS, [], T0 + LOOK, {
      until: T0 + 30_000,
      finders: [{ finder: "musicbrainz", musicApps: ["youtube"] }],
    });
    expect(await runInDurableObject(object(), (_, state) => state.storage.get("queuedWait"))).toEqual({
      until: T0 + 30_000,
      finders: ["musicbrainz"],
    });
    const nextUntil = T0 + 30_000 + LOOK;
    expect(await object().startLook(T0 + 30_000, nextUntil)).toBe(true);
    expect(await runInDurableObject(object(), (_, state) => state.storage.get("queuedWait"))).toBeUndefined();
    await object().finishLook(DETAILS, [], nextUntil);
  });
});

describe("closing an open bop page's socket", () => {
  it("closes a socket with 1008 when the client sends a message", async () => {
    await object().record(RECORDING, [SPOTIFY], lock(T0));
    const response = await object().fetch(liveRequest());
    expect(response.status).toBe(101);
    const socket = response.webSocket!;
    const closed = new Promise<{ readonly code: number; readonly reason: string }>((resolve) => {
      socket.addEventListener("close", ({ code, reason }: { readonly code: number; readonly reason: string }) => {
        resolve({ code, reason });
      });
    });
    socket.accept();
    socket.send("unexpected");
    expect(await closed).toEqual({ code: 1008, reason: "unexpected message" });
    await object().finishLook(DETAILS, [], T0 + LOOK);
  });

  it("normalizes non-sendable close codes 1005, 1006, and 1015 to 1000", async () => {
    await object().record(RECORDING, [SPOTIFY], null);
    const seen = await runInDurableObject(object(), (instance) =>
      Promise.all(
        [1005, 1006, 1015, 1001].map((code) => {
          const { 0: client, 1: server } = new WebSocketPair();
          client.accept();
          server.accept();
          const closed = new Promise<number>((resolve) => {
            client.addEventListener("close", (event: { readonly code: number }) => {
              resolve(event.code);
            });
          });
          instance.webSocketClose(server, code);
          return closed;
        }),
      ),
    );
    expect(seen).toEqual([1000, 1000, 1000, 1001]);
  });
});

describe("capping an open bop page's sockets", () => {
  it("refuses new sockets with 503 once the per-bop cap is reached", async () => {
    await object().record(RECORDING, [SPOTIFY], lock(T0));
    const pages = await Promise.all(Array.from({ length: MAX_SOCKETS }, () => connect()));
    const overflow = await object().fetch(liveRequest());
    expect(overflow.status).toBe(503);
    await object().finishLook(DETAILS, [], T0 + LOOK);
    await Promise.all(pages.map((page) => page.closed));
  });
});
