import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { bopStore } from "../src/bop-store";
import { FINDERS } from "../src/real-links";
import { switchedOn } from "../src/secrets";
import type { Bop, LiveMessage, MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../src/types";
import { resetBops, storedMatches, testBopStore, testStart } from "./bops";
import musicBrainzJson from "./fixtures/musicbrainz-isrc.json?raw";
import { addQueuedFinder, linesDrained } from "./lines";
import { musicBrainzAnswers, musicBrainzCalls, musicBrainzHeld } from "./musicbrainz";

let T0 = testStart();
const DAY = 24 * 60 * 60 * 1000;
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
const SEARCHED: MusicAppLink = {
  musicApp: "youtube",
  trackId: "searched",
  url: "https://music.youtube.com/watch?v=searched",
  match: "fuzzy",
};
const BUSY = {
  status: 503,
  body: '{"error": "The MusicBrainz web server is currently busy. Please try again later."}',
};
/** What MusicBrainz knows of the song when it has a Tidal link and no YouTube one. */
const TIDAL_ONLY = {
  body: JSON.stringify({
    isrc: RICK.isrc,
    recordings: [
      {
        length: RICK.durationMs,
        relations: [{ "target-type": "url", url: { resource: "https://tidal.com/browse/track/490851477" } }],
      },
    ],
  }),
};

/** A search finder for YouTube Music that follows the MusicBrainz finder. */
const addFollower = () =>
  addQueuedFinder("search", { musicApps: ["youtube"], queued: { follows: "musicbrainz" }, answer: () => [SEARCHED] });

/** A pasted bop whose look has ended with nothing more found, so its queued finders are due. */
async function looked(store = testBopStore(() => T0)): Promise<Bop> {
  const { bop } = await store.recordPaste({
    source: { meta: RICK, link: SPOTIFY },
    links: [],
    details: {},
    failed: false,
    pastedLinks: [],
  });
  await store.recordLook({ bop, source: null, links: [], details: {}, failed: false });
  return bop;
}

/** A bop page's socket: every message it got, and whether the bop's object closed it. */
async function connect(id: string): Promise<{ messages: LiveMessage[]; closed: Promise<void> }> {
  const response = await env.BOPS.getByName(id).fetch(
    new Request(`https://boppin.test/s/${id}/live`, { headers: { Upgrade: "websocket" } }),
  );
  const socket = response.webSocket!;
  const messages: LiveMessage[] = [];
  const closed = new Promise<void>((resolve) => socket.addEventListener("close", () => resolve()));
  socket.addEventListener("message", (event) => void messages.push(JSON.parse(event.data as string) as LiveMessage));
  socket.accept();
  return { messages, closed };
}

beforeEach(async () => {
  await resetBops();
  T0 = testStart();
});

describe("a queued finder that follows the MusicBrainz finder", () => {
  it("is asked when MusicBrainz left its music app without a real link, with the bop's details", async () => {
    const search = addFollower();
    musicBrainzAnswers({ [RICK.isrc!]: TIDAL_ONLY });
    const bop = await looked();
    await linesDrained();

    expect(musicBrainzCalls.map((call) => call.isrc)).toEqual(["GBARL0600786"]);
    expect(search.asked).toEqual([RICK]);
    expect(await storedMatches(bop.recording.id)).toEqual({ spotify: "source", tidal: "isrc", youtube: "fuzzy" });
  });

  it("is never asked when MusicBrainz found its music app's link", async () => {
    const search = addFollower();
    musicBrainzAnswers({ [RICK.isrc!]: { body: musicBrainzJson } });
    const bop = await looked();
    await linesDrained();

    expect(search.asked).toEqual([]);
    expect(await storedMatches(bop.recording.id)).toMatchObject({ youtube: "isrc" });
  });

  it("isn't asked when MusicBrainz failed: its answer is still to come", async () => {
    const search = addFollower();
    musicBrainzAnswers(() => BUSY);
    const bop = await looked();
    await linesDrained();

    expect(musicBrainzCalls).toHaveLength(3);
    expect(search.asked).toEqual([]);
    expect((await testBopStore(() => T0).open(bop.recording.id))?.looking).toBe(false);
  });

  it("is asked again on a look MusicBrainz isn't asked on, having answered for the bop a moment ago", async () => {
    const search = addQueuedFinder("search", { musicApps: ["youtube"], queued: { follows: "musicbrainz" } });
    const store = testBopStore(() => T0);
    const bop = await looked(store);
    await linesDrained();
    expect(await store.startLook(bop.recording.id)).toBe(true);
    await store.recordLook({ bop, source: null, links: [], details: {}, failed: false });
    await linesDrained();

    expect(musicBrainzCalls).toHaveLength(1);
    expect(search.asked).toHaveLength(2);
    expect((await store.open(bop.recording.id))?.looking).toBe(false);
  });

  it("isn't queued when it can't run on the bop's details, and the look still ends", async () => {
    const search = addQueuedFinder("search", {
      musicApps: ["youtube"],
      queued: { follows: "musicbrainz" },
      canRun: () => false,
    });
    const bop = await looked();
    await linesDrained();

    expect(search.asked).toEqual([]);
    expect((await testBopStore(() => T0).open(bop.recording.id))?.looking).toBe(false);
  });
});

describe("a queued finder's answer", () => {
  it("keeps a music app's link on the music app's own host when a link off it comes first", async () => {
    const offHost: MusicAppLink = { ...SEARCHED, url: "https://example.test/watch?v=searched" };
    addQueuedFinder("search", {
      musicApps: ["youtube"],
      queued: { follows: "musicbrainz" },
      answer: () => [offHost, SEARCHED],
    });
    const bop = await looked();
    await linesDrained();
    expect(
      (await env.BOPS.getByName(bop.recording.id).read())!.links.find((link) => link.musicApp === "youtube")?.url,
    ).toBe(SEARCHED.url);
  });
});

describe("a line that can't be reached at the look's end", () => {
  it("ends the look as failed, so the bop is due again ten minutes later", async () => {
    const unreachable = {
      getByName: () => ({ enqueue: () => Promise.reject(new Error("the line is down")) }),
    } as unknown as Env["LINES"];
    const events: unknown[] = [];
    const storeAt = (now: number) =>
      bopStore({
        db: env.DB,
        bops: env.BOPS,
        lines: unreachable,
        finders: switchedOn({}, FINDERS),
        now: () => now,
        log: (entry) => void events.push(entry.event),
      });
    const bop = await looked(storeAt(T0));

    expect(events).toEqual(["line_enqueue_failed", "line_enqueue_failed", "line_enqueue_failed"]);
    const after = (await storeAt(T0).open(bop.recording.id))!;
    expect(after.looking).toBe(false);
    expect(storeAt(T0 + 9 * 60 * 1000).isDue(after.bop)).toBe(false);
    expect(storeAt(T0 + 11 * 60 * 1000).isDue(after.bop)).toBe(true);
  });
});

describe("a bop page open while queued finders are asked", () => {
  it("gets both finders' links, and done only after the last", async () => {
    addFollower();
    const musicBrainz = musicBrainzHeld({ [RICK.isrc!]: TIDAL_ONLY });
    const bop = await looked();
    const page = await connect(bop.recording.id);

    musicBrainz.release();
    await linesDrained();
    await page.closed;
    expect(page.messages).toEqual<LiveMessage[]>([
      { type: "snapshot", links: [{ musicApp: "spotify", url: SPOTIFY.url }] },
      { type: "link", links: [{ musicApp: "tidal", url: "https://tidal.com/track/490851477" }] },
      { type: "link", links: [{ musicApp: "youtube", url: SEARCHED.url }] },
      { type: "done" },
    ]);
  });

  it("gets done after the answers of two finders queued side by side, not after the first", async () => {
    const slow = addQueuedFinder("slow", { musicApps: ["youtube"], queued: { gapMs: 0 }, answer: () => [SEARCHED] });
    const musicBrainz = musicBrainzHeld({ [RICK.isrc!]: TIDAL_ONLY });
    const bop = await looked();
    const page = await connect(bop.recording.id);
    while (slow.asked.length === 0) await new Promise((resolve) => setTimeout(resolve, 10));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(page.messages.at(-1)).toEqual<LiveMessage>({
      type: "link",
      links: [{ musicApp: "youtube", url: SEARCHED.url }],
    });

    musicBrainz.release();
    await linesDrained();
    await page.closed;
    expect(page.messages.slice(-2)).toEqual<LiveMessage[]>([
      { type: "link", links: [{ musicApp: "tidal", url: "https://tidal.com/track/490851477" }] },
      { type: "done" },
    ]);
  });
});

describe("a queued finder left out of the store's finders", () => {
  it("isn't queued, and its music apps make no bop due", async () => {
    const withoutMusicBrainz = switchedOn({}, FINDERS).filter((finder) => finder.name !== "musicbrainz");
    const storeAt = (now: number) => testBopStore(() => now, undefined, withoutMusicBrainz);
    const bop = await looked(storeAt(T0));
    await linesDrained();

    expect(musicBrainzCalls).toEqual([]);
    expect((await storeAt(T0).open(bop.recording.id))?.looking).toBe(false);
    const real = (musicApp: "apple" | "deezer" | "qqmusic" | "bandcamp"): MusicAppLink => ({
      musicApp,
      trackId: "1",
      url: `https://example.test/${musicApp}`,
      match: "fuzzy",
    });
    await storeAt(T0).recordFound(bop.recording.id, [real("apple"), real("deezer"), real("qqmusic"), real("bandcamp")]);
    const missingTidalAndYouTube = (await storeAt(T0).find({ id: bop.recording.id }))!;
    expect(storeAt(T0 + DAY).isDue(missingTidalAndYouTube)).toBe(false);
    expect(testBopStore(() => T0 + DAY).isDue(missingTidalAndYouTube)).toBe(true);
  });
});
