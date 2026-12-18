import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { IsrcAnswer, IsrcSource } from "../src/isrc-sources";
import { itunesGate } from "../src/music-apps/itunes";
import type { SecretValues } from "../src/secrets";
import type { TrackMeta } from "../src/types";
import { resetBops } from "./bops";
import { HEALTHY, recordedFetcher, testLooksFor } from "./helpers";

const SPOTIFY_LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
const NO_DEEZER_MATCH = JSON.stringify({ data: [], total: 0 });
const NOTHING: IsrcAnswer = { isrcs: [], links: [], details: {} };

/** `asked` fills with the names of the sources asked, in the order they are. */
function fakeSources() {
  const asked: string[] = [];
  /** A source that makes no request: it gives `answer`, or never answers. */
  const fakeSource = (
    name: string,
    options: Partial<Pick<IsrcSource, "kind" | "musicApp" | "secrets">> & {
      readonly wait?: "direct" | "queued";
      readonly answer?: IsrcAnswer | "never";
      readonly throws?: boolean;
    } = {},
  ): IsrcSource => {
    const find = (): Promise<IsrcAnswer> => {
      asked.push(name);
      if (options.throws === true) return Promise.reject(new Error(`${name} is down`));
      if (options.answer === "never") return new Promise<IsrcAnswer>(() => {});
      return Promise.resolve(options.answer ?? NOTHING);
    };
    const shared = {
      name,
      kind: options.kind ?? "by-name",
      secrets: options.secrets ?? [],
      find,
      ...(options.musicApp === undefined ? {} : { musicApp: options.musicApp }),
    };
    return options.wait === "queued"
      ? { ...shared, wait: "queued", line: "musicbrainz", inLine: () => Promise.resolve([]) }
      : { ...shared, wait: "direct" };
  };
  return { asked, fakeSource };
}

const found = (...isrcs: readonly string[]): IsrcAnswer => ({ isrcs, links: [], details: {} });

function setup(isrcSources: readonly IsrcSource[], secrets: SecretValues = {}, isrcWaitMs?: number) {
  const fake = recordedFetcher({ ...HEALTHY, "https://api.deezer.com/search": { body: NO_DEEZER_MATCH } });
  const { looks, store } = testLooksFor(env, fake.fetch, {
    now: () => Date.now(),
    log: () => {},
    itunesGate: itunesGate(() => null),
    isrcSources,
    secrets,
    isrcWaitMs,
  });
  return { store, paste: (input: string) => looks.paste(input, "boppin.test") };
}

async function failureOf(pending: Promise<unknown>): Promise<unknown> {
  try {
    await pending;
  } catch (error) {
    return error;
  }
  throw new Error("expected the paste to fail");
}

const COULD_NOT_FIND = { code: "songNotFound", values: {} };

beforeEach(resetBops);

describe("the ISRC sources a paste without an ISRC asks", () => {
  it("stop at the first that gives an ISRC: the bop shows it, and no later source is asked", async () => {
    const { asked, fakeSource } = fakeSources();
    const { paste } = setup([
      fakeSource("misses"),
      fakeSource("finds", { answer: found("QZPRB2600001", "QZPRB2600002") }),
      fakeSource("later", { answer: found("QZPRB2600003") }),
    ]);
    const { bop } = await paste(SPOTIFY_LINK);
    expect(bop.recording.isrc).toBe("QZPRB2600001");
    expect(asked).toEqual(["misses", "finds"]);
  });

  it("are asked by track first, then by name directly, then through a line, whatever the list's order", async () => {
    const { asked, fakeSource } = fakeSources();
    const { paste } = setup([
      fakeSource("queued", { wait: "queued" }),
      fakeSource("by-name"),
      fakeSource("by-track", { kind: "by-track", musicApp: "spotify" }),
    ]);
    expect(await failureOf(paste(SPOTIFY_LINK))).toMatchObject(COULD_NOT_FIND);
    expect(asked).toEqual(["by-track", "by-name", "queued"]);
  });

  it("ask a by-track source only for a paste from its own music app", async () => {
    const { asked, fakeSource } = fakeSources();
    const { paste } = setup([
      fakeSource("deezer-api", { kind: "by-track", musicApp: "deezer", answer: found("QZPRB2600001") }),
      fakeSource("by-name", { answer: found("QZPRB2600002") }),
    ]);
    expect((await paste(SPOTIFY_LINK)).bop.recording.isrc).toBe("QZPRB2600002");
    expect(asked).toEqual(["by-name"]);
  });

  it("leave out a source whose secret isn't set, and ask it once the secret is", async () => {
    const { asked, fakeSource } = fakeSources();
    const keyed = fakeSource("keyed", { secrets: ["KEYED_TOKEN"], answer: found("QZPRB2600001") });
    expect(await failureOf(setup([keyed]).paste(SPOTIFY_LINK))).toMatchObject(COULD_NOT_FIND);
    expect(asked).toEqual([]);
    expect((await setup([keyed], { KEYED_TOKEN: "t" }).paste(SPOTIFY_LINK)).bop.recording.isrc).toBe("QZPRB2600001");
  });

  it("end as a miss once the wait has gone by, 3 s on boppin.de, asking no later source", async () => {
    // boppin.de's own wait is read off what a source is told, not waited out.
    let until = 0;
    const told: IsrcSource = {
      name: "told",
      kind: "by-name",
      wait: "direct",
      secrets: [],
      find: (ask) => {
        until = ask.until;
        return Promise.resolve(NOTHING);
      },
    };
    const toldFrom = Date.now();
    expect(await failureOf(setup([told]).paste(SPOTIFY_LINK))).toMatchObject(COULD_NOT_FIND);
    expect(until - toldFrom).toBeGreaterThanOrEqual(3000);
    expect(until - toldFrom).toBeLessThan(4500);

    const waitMs = 300;
    const { asked, fakeSource } = fakeSources();
    const { paste } = setup(
      [fakeSource("hangs", { answer: "never" }), fakeSource("finds", { answer: found("QZPRB2600001") })],
      {},
      waitMs,
    );
    const started = Date.now();
    expect(await failureOf(paste(SPOTIFY_LINK))).toMatchObject(COULD_NOT_FIND);
    expect(Date.now() - started).toBeGreaterThanOrEqual(waitMs);
    expect(Date.now() - started).toBeLessThan(waitMs + 1500);
    expect(asked).toEqual(["hangs"]);
  });

  it("say a music service isn't answering, naming none, when a source failed and none found an ISRC", async () => {
    const { asked, fakeSource } = fakeSources();
    const { paste } = setup([fakeSource("deezer", { musicApp: "deezer", throws: true }), fakeSource("misses")]);
    expect(await failureOf(paste(SPOTIFY_LINK))).toMatchObject({ code: "musicAppNotAnswering", values: {} });
    expect(asked).toEqual(["deezer", "misses"]);
  });

  it("lead a paste whose ISRCs two bops hold to the first in source order", async () => {
    const { fakeSource } = fakeSources();
    const { store, paste } = setup([fakeSource("finds", { answer: found("QZPRB2600002", "QZPRB2600001") })]);
    const seed = (isrc: string, id: string) => {
      const meta: TrackMeta = {
        title: "Never Gonna Give You Up",
        artist: "Rick Astley",
        album: null,
        durationMs: 213_573,
        artworkUrl: null,
        isrc,
      };
      return store.recordPaste({
        source: {
          meta,
          link: { musicApp: "deezer", trackId: id, url: `https://www.deezer.com/track/${id}`, match: "source" },
        },
        links: [],
        details: {},
        failed: false,
        pastedLinks: [],
      });
    };
    const first = await seed("QZPRB2600001", "1");
    const second = await seed("QZPRB2600002", "2");
    const { bop } = await paste(SPOTIFY_LINK);
    expect(bop.recording.id).toBe(second.bop.recording.id);
    expect((await store.find({ isrcs: ["QZPRB2600001"] }))?.recording.id).toBe(first.bop.recording.id);
  });
});
