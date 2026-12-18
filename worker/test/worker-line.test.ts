import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Line } from "../src/index";
import { ISRC_SOURCES, type IsrcSource, type QueuedIsrcSource } from "../src/isrc-sources";
import { lineOf } from "../src/line";
import { FINDERS, type AnyFinder, type QueuedFinder } from "../src/real-links";
import type { MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../src/types";
import { resetBops, testBopStore } from "./bops";
import { fakeQueuedFinder, fakeQueuedIsrcSource } from "./lines";
import { musicBrainzSearches } from "./musicbrainz";

beforeEach(resetBops);

afterEach(() => {
  vi.restoreAllMocks();
});

const RICK: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 213_573,
  artworkUrl: null,
  isrc: "GBARL0600786",
};
const SPOTIFY: MusicAppLink = {
  musicApp: "spotify",
  trackId: "4uLU6hMCjMI75M1A2tKUQC",
  url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  match: "source",
};
const DEEZER_TRACK = "https://api.deezer.com/track/3135556";
const DEEZER_SUGGEST = "https://api.deezer.com/search?q=blinding%20lig&limit=5";

/** The network as the Worker's fetcher reaches it: the runtime's `fetch`, which the line and the Worker share in this isolate. */
function network(answer: (url: string) => Response) {
  const asked: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const url = input instanceof Request ? input.url : String(input);
    asked.push(url);
    return Promise.try(answer, url);
  });
  return asked;
}

const refused = () => new Response("slow down", { status: 429, headers: { "Retry-After": "1" } });
const noSongs = () => new Response('{"data":[]}');
const refusing = (refusedUrl: string) => (url: string) => (url === refusedUrl ? refused() : noSongs());

/** Whether the Worker's suggestions hold back from Deezer, as they do only while its gate is closed. */
async function deezerGateClosed(asked: readonly string[]): Promise<boolean> {
  const before = asked.length;
  const body = new URLSearchParams({ q: "blinding lig" });
  // A visitor of its own each time: the local limiter keeps its counts for the whole run.
  await exports.default.fetch(
    new Request("https://boppin.test/api/suggest", {
      method: "POST",
      body,
      headers: { "CF-Connecting-IP": crypto.randomUUID() },
    }),
  );
  return !asked.slice(before).includes(DEEZER_SUGGEST);
}

/** The Worker's gate stays closed for the rest of the isolate's second after a test's refusal. */
async function deezerGateOpen(asked: readonly string[]): Promise<void> {
  for (let tries = 0; tries < 30; tries++) {
    if (!(await deezerGateClosed(asked))) return;
    await scheduler.wait(100);
  }
  throw new Error("the Deezer gate never opened");
}

/**
 * The runtime builds the Worker's `Line` from its state and `env` alone, so it goes by the
 * module's own lists: a stand-in is put there for the test, and taken out after.
 */
async function inWorkerList<E, T>(list: readonly E[], entry: E, run: () => Promise<T>): Promise<T> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The list is a plain array, readonly only to the Worker's own code.
  const entries = list as E[];
  entries.push(entry);
  try {
    return await run();
  } finally {
    entries.splice(entries.indexOf(entry), 1);
  }
}

function standInFinder(call: (fetcher: Fetcher) => Promise<unknown>): QueuedFinder {
  return fakeQueuedFinder("stand-in", { answer: async (_details, fetcher) => (await call(fetcher), []) }).finder;
}

/** Waits in the MusicBrainz finder's line, which the Worker's env switches on without a secret. */
function standInSource(call: (fetcher: Fetcher) => Promise<unknown>): QueuedIsrcSource {
  return fakeQueuedIsrcSource("stand-in", "musicbrainz", async (_details, fetcher) => (await call(fetcher), []));
}

/** Only the alarm takes a bop from the line, and the runtime would run the tests' `Line`'s. */
async function workerLineTakesTurn(finder: QueuedFinder): Promise<void> {
  // Recorded before the stand-in is listed, so no line of the tests' own takes the bop first.
  const { bop } = await testBopStore(
    () => Date.now(),
    () => {},
    [],
  ).recordPaste({ source: { meta: RICK, link: SPOTIFY }, links: [], details: {}, failed: false, pastedLinks: [] });
  await inWorkerList<AnyFinder, void>(FINDERS, finder, () =>
    runInDurableObject(lineOf(env.LINES, finder.name), async (_, state) => {
      state.storage.sql.exec(
        "INSERT INTO waiting (bop_id, finder, tries, seq) VALUES (?, ?, 0, 1)",
        bop.recording.id,
        finder.name,
      );
      await new Line(state, env).alarm();
    }),
  );
}

function workerLineAsksFirst(source: QueuedIsrcSource) {
  return inWorkerList<IsrcSource, unknown>(ISRC_SOURCES, source, () =>
    runInDurableObject(lineOf(env.LINES, source.line), (_, state) =>
      new Line(state, env).askFirst(source.name, RICK, Date.now() + 3000),
    ),
  );
}

describe("the Deezer gate and the Worker's line", () => {
  it("closes the Deezer gate when Deezer refuses a queued finder's call with a 429", async () => {
    const asked = network(refusing(DEEZER_TRACK));
    await deezerGateOpen(asked);

    await workerLineTakesTurn(standInFinder((fetcher) => fetcher(DEEZER_TRACK)));

    expect(asked).toContain(DEEZER_TRACK);
    expect(await deezerGateClosed(asked)).toBe(true);
  });

  it("closes the Deezer gate when Deezer refuses a waited call with a 429", async () => {
    const asked = network(refusing(DEEZER_TRACK));
    await deezerGateOpen(asked);

    expect(await workerLineAsksFirst(standInSource((fetcher) => fetcher(DEEZER_TRACK)))).toEqual({
      kind: "answered",
      isrcs: [],
      calls: 1,
    });

    expect(asked).toContain(DEEZER_TRACK);
    expect(await deezerGateClosed(asked)).toBe(true);
  });
});

const NOT_DEEZER = "https://musicbrainz.org/ws/2/recording?query=isrc:GBARL0600786&fmt=json";

describe("the Worker's line", () => {
  it("hands back the answer to a call that isn't Deezer's untouched, and closes nothing", async () => {
    const asked = network(refusing(NOT_DEEZER));
    await deezerGateOpen(asked);
    let answer: { status: number; retryAfter: string | null; body: string } | undefined;

    await workerLineTakesTurn(
      standInFinder(async (fetcher) => {
        const response = await fetcher(NOT_DEEZER);
        answer = {
          status: response.status,
          retryAfter: response.headers.get("Retry-After"),
          body: await response.text(),
        };
      }),
    );

    expect(answer).toEqual({ status: 429, retryAfter: "1", body: "slow down" });
    expect(await deezerGateClosed(asked)).toBe(false);
  });

  it("asks through the runtime's fetch, by the lists the Worker's env switches on", async () => {
    const asked = network(
      () => new Response('{"created":"2026-11-25T21:50:00.000Z","count":0,"offset":0,"recordings":[]}'),
    );

    const answer = await runInDurableObject(lineOf(env.LINES, "musicbrainz"), (_, state) =>
      new Line(state, env).askFirst("musicbrainz", RICK, Date.now() + 3000),
    );

    expect(answer).toEqual({ kind: "answered", isrcs: [], calls: 1 });
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/^https:\/\/musicbrainz\.org\/ws\/2\/recording\?/u);
    expect(musicBrainzSearches).toEqual([]);
  });
});
