import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRouter } from "../src/router";
import type { MusicAppLink } from "@boppin/bop";
import type { Log } from "../src/lib/log";
import type { TrackRef } from "@boppin/paste";
import { bindingSteps, type Steps } from "../src/look-steps";
import { songSuggest } from "../src/song-search";
import type { TrackMeta } from "../src/types";
import { looksEnded, resetBops } from "./bops";
import searchPageHtml from "./fixtures/apple-search.html?raw";
import songPageHtml from "./fixtures/apple-song.html?raw";
import { itunesGate as newItunesGate } from "../src/music-apps/itunes";
import { HEALTHY, recordedFetcher, testLooksFor, type Routes } from "./helpers";

const META: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 214_000,
  artworkUrl: null,
  isrc: null,
};
const TRACK: TrackRef = {
  kind: "track",
  musicApp: "spotify",
  id: "4uLU6hMCjMI75M1A2tKUQC",
  storefront: null,
  canonical: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
};

const cpu = () => Promise.reject(new Error("Worker exceeded CPU time limit."));

function cutOff(): Steps {
  return {
    expand: cpu,
    isrc: cpu,
    source: cpu,
    findLinks: cpu,
    findIsrcs: cpu,
    recordPaste: cpu,
    recordFound: cpu,
    recordLook: cpu,
  };
}

function overCutOffBinding() {
  const logged: Array<Record<string, unknown>> = [];
  return { logged, steps: bindingSteps(cutOff(), (entry) => void logged.push(entry)) };
}

describe("binding adapter: a lookup whose call is refused or cut off", () => {
  const failed = { ok: false, refused: null, error: "Worker exceeded CPU time limit.", calls: 0 };
  const lookups: Array<[string, (steps: Steps) => Promise<unknown>, unknown]> = [
    [
      "expand",
      (steps) =>
        steps.expand({
          kind: "short",
          musicApp: "spotify",
          url: "https://spotify.link/abc",
          canonical: "https://spotify.link/abc",
        }),
      failed,
    ],
    ["isrc", (steps) => steps.isrc("GBARL0600786"), failed],
    ["source", (steps) => steps.source(TRACK), failed],
    // A finder's step is logged under the finder's name.
    ["deezer", (steps) => steps.findLinks("deezer", META), { links: [], details: {}, failed: true, calls: 0 }],
    ["apple", (steps) => steps.findLinks("apple", META), { links: [], details: {}, failed: true, calls: 0 }],
    // So is an ISRC source's.
    [
      "musicbrainz",
      (steps) => steps.findIsrcs("musicbrainz", { track: TRACK, details: META, until: Date.now() + 3000 }),
      { isrcs: [], links: [], details: {}, failed: true, calls: 0 },
    ],
  ];

  it.each(lookups)("%s becomes its failure result and logs step_failed", async (step, call, expected) => {
    const { steps, logged } = overCutOffBinding();
    await expect(call(steps)).resolves.toEqual(expected);
    expect(logged).toEqual([{ event: "step_failed", step, error: "Worker exceeded CPU time limit." }]);
  });

  it("passes a failing record step on, so it fails the paste", async () => {
    const { steps } = overCutOffBinding();
    const look = { links: [], details: {}, failed: false };
    const link: MusicAppLink = { musicApp: "spotify", trackId: TRACK.id, url: TRACK.canonical, match: "source" };
    const recording = { id: "Ab3dE9xZ", ...META, createdAt: 0, checkedAt: 0 };
    await expect(steps.recordPaste({ ...look, source: { meta: META, link }, pastedLinks: [] })).rejects.toThrow(
      "Worker exceeded CPU time limit.",
    );
    await expect(steps.recordFound("Ab3dE9xZ", [])).rejects.toThrow("Worker exceeded CPU time limit.");
    await expect(steps.recordLook({ ...look, bop: { recording, links: [link] }, source: META })).rejects.toThrow(
      "Worker exceeded CPU time limit.",
    );
  });
});

const SPOTIFY_LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
const PASTE_FAILED = "A music service didn&#39;t answer. Try again in a minute.";

type Fetch = (request: Request) => Promise<Response>;

function form(url: string): Request {
  return new Request("https://boppin.test/api/paste", {
    method: "POST",
    redirect: "manual",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ url }).toString(),
  });
}

/** Each music app's match kind on the bop page: `search` or `real`. */
async function bopPage(fetch: Fetch, location: string): Promise<Record<string, string>> {
  const page = await (await fetch(new Request(`https://boppin.test${location}`))).text();
  return Object.fromEntries(
    [...page.matchAll(/<a class="music-app music-app-([\w-]+)( is-search)?"/gu)].map((match) => [
      match[1]!,
      match[2] === undefined ? "real" : "search",
    ]),
  );
}

function musicAppOverBinding(cut: (inProcess: Steps) => Partial<Steps>) {
  const fake = recordedFetcher(HEALTHY);
  const logged: Array<Record<string, unknown>> = [];
  const itunesGate = newItunesGate(() => null);
  const log: Log = (entry) => void logged.push(entry);
  const router = createRouter({
    looksFor: (workerEnv) =>
      testLooksFor(workerEnv, fake.fetch, {
        now: () => Date.now(),
        log,
        itunesGate,
        steps: (inProcess) => bindingSteps({ ...inProcess, ...cut(inProcess) }, log),
      }),
    suggestFor: () =>
      songSuggest({
        fetcher: fake.fetch,
        throttled: () => Promise.resolve(false),
        allowed: () => Promise.resolve(true),
        log,
      }),
  });
  const contexts: ExecutionContext[] = [];
  const fetch: Fetch = (request) => {
    const ctx = createExecutionContext();
    contexts.push(ctx);
    return router.fetch(request, env, ctx);
  };
  const settled = () => Promise.all(contexts.map((ctx) => waitOnExecutionContext(ctx)));
  return { fetch, settled, logged };
}

const appleCutOff = (inProcess: Steps): Partial<Steps> => ({
  findLinks: (finder, details) => (finder === "apple" ? cpu() : inProcess.findLinks(finder, details)),
});

describe("binding adapter in a paste", () => {
  beforeEach(resetBops);

  it("keeps the bop when Apple's call is cut off after the answer: Apple keeps its search link", async () => {
    const { fetch, settled, logged } = musicAppOverBinding(appleCutOff);
    const response = await fetch(form(SPOTIFY_LINK));
    expect(response.status).toBe(303);
    await settled();
    expect(await bopPage(fetch, response.headers.get("Location")!)).toMatchObject({
      spotify: "real",
      deezer: "real",
      apple: "search",
    });
    expect(logged).toContainEqual({ event: "step_failed", step: "apple", error: "Worker exceeded CPU time limit." });
  });

  it("answers a cut-off source step with the same 502 as a music app that doesn't answer", async () => {
    const { fetch, logged } = musicAppOverBinding(() => ({ source: cpu }));
    const response = await fetch(form(SPOTIFY_LINK));
    expect(response.status).toBe(502);
    expect(await response.text()).toContain(PASTE_FAILED);
    expect(logged).toContainEqual({ event: "step_failed", step: "source", error: "Worker exceeded CPU time limit." });
  });

  it("fails the paste when the record step is cut off", async () => {
    const { fetch } = musicAppOverBinding(() => ({ recordPaste: cpu }));
    const response = await fetch(form(SPOTIFY_LINK));
    expect(response.status).toBe(502);
    expect(await response.text()).toContain(PASTE_FAILED);
  });

  it("keeps the paste's answer when the look's record steps are cut off after it", async () => {
    const { fetch, settled, logged } = musicAppOverBinding(() => ({ recordFound: cpu, recordLook: cpu }));
    const response = await fetch(form(SPOTIFY_LINK));
    expect(response.status).toBe(303);
    await settled();
    expect(logged).toContainEqual(expect.objectContaining({ event: "found_write_failed" }));
    expect(logged).toContainEqual(
      expect.objectContaining({ event: "look_failed", error: "Worker exceeded CPU time limit." }),
    );
  });
});

/** Runs every step through the real STEPS binding. */
const throughWorker: Fetch = (request) => exports.default.fetch(request);

/** The look runs after the Worker's answer, where the test can't wait on it: read the page until Apple's link is in. */
async function onceAppleIsIn(location: string): Promise<Record<string, string>> {
  for (let tries = 0; tries < 50; tries++) {
    const shown = await bopPage(throughWorker, location);
    if (shown.apple === "real") return shown;
    await scheduler.wait(50);
  }
  return bopPage(throughWorker, location);
}

/**
 * Answers the music apps from recordings. The steps run in this test's isolate, so they see this
 * stub. The queued finders' lines have a fetcher of their own (`test/lines.ts`).
 */
function musicAppsAnswer(routes: Routes) {
  const fake = recordedFetcher(routes);
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) =>
    fake.fetch(input instanceof Request ? input.url : String(input), init),
  );
  return fake;
}

// In this order: the throttled case closes the Worker's iTunes gate for the rest of the file.
describe("production: the Worker over the STEPS binding", () => {
  beforeEach(resetBops);
  // The look outlives the Worker's answer: let it end on the recorded answers before they go.
  afterEach(async () => {
    await looksEnded();
    vi.restoreAllMocks();
  });

  it("pastes a Spotify link with each step an invocation of its own, and finds Apple's link after the answer", async () => {
    const fake = musicAppsAnswer(HEALTHY);
    const response = await throughWorker(form(`${SPOTIFY_LINK}?si=abc`));
    expect(response.status).toBe(303);
    expect(response.headers.get("X-Boppin-Upstream-Calls")).toBe("2");
    expect(await onceAppleIsIn(response.headers.get("Location")!)).toEqual({
      spotify: "real",
      apple: "real",
      deezer: "real",
      youtube: "search",
      tidal: "search",
      amazon: "search",
      soundcloud: "search",
      qobuz: "search",
      audiomack: "search",
      bandcamp: "search",
      qqmusic: "search",
    });
    expect(fake.calls).toHaveLength(3);
  });

  it("reads Apple's pages after the answer when the iTunes API is throttled", async () => {
    const fake = musicAppsAnswer({
      ...HEALTHY,
      "https://itunes.apple.com/search": { status: 429, headers: { "Retry-After": "30" } },
      "https://music.apple.com/de/search": { body: searchPageHtml },
      "https://music.apple.com/de/song/": { body: songPageHtml },
    });
    const response = await throughWorker(form(SPOTIFY_LINK));
    expect(response.status).toBe(303);
    expect((await onceAppleIsIn(response.headers.get("Location")!)).apple).toBe("real");
    // The search page, then three song pages: every hit's recorded page is on "3 Originals", not
    // the shared "Whenever You Need Somebody", so none stops the reading before the cap.
    expect(fake.calls.filter((url) => url.startsWith("https://music.apple.com/"))).toHaveLength(4);
  });
});
