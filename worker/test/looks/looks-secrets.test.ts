import { beforeEach, describe, expect, it } from "vitest";
import { Refusal } from "@boppin/paste";
import { ask } from "../../src/http/http";
import { FINDERS } from "../../src/finders/real-links";
import type { Finder } from "../../src/music-apps/finder-types";
import type { SecretValues } from "../../src/lib/secrets";
import type { SourceMusicApp } from "../../src/music-apps/source-music-apps";
import type { MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../../src/lib/types";
import { resetBops, testBopStore, testStart, matches } from "../bops";
import deezerIsrcJson from "../fixtures/deezer-isrc.json?raw";
import { failureOf, HEALTHY } from "../helpers";
import { linesDrained } from "../lines";
import { SPOTIFY_LINK, DEEZER_LINK } from "../song-links";
import { setup, afterLook, outcomes, sourceMusicAppsWithSpotify } from "./looks-setup";

beforeEach(resetBops);

const toKeyed = (calls: readonly string[]) => calls.filter((url) => url.startsWith("https://keyed.test/"));

const AMAZON: MusicAppLink = {
  musicApp: "amazon",
  trackId: "B0FAKE0001",
  url: "https://music.amazon.com/tracks/B0FAKE0001",
  match: "isrc",
};
const keyed: Finder = {
  name: "keyed",
  musicApps: ["amazon"],
  secrets: ["TEST_KEY"],
  canRun: () => true,
  async find(_details, { fetcher, secrets }) {
    const answer = await ask(fetcher, `https://keyed.test/search?key=${secrets.TEST_KEY}`, {
      label: "Keyed",
      read: "json",
    });
    if (answer.kind !== "answered") throw answer.error;
    return { links: [AMAZON], details: {} };
  },
};
const finders = [...FINDERS, keyed];

describe("a finder that names a secret", () => {
  it("isn't asked while the secret is unset, and the paste makes the calls it made before", async () => {
    const { fake, store, paste } = setup(HEALTHY, { finders });
    const result = await paste(SPOTIFY_LINK);
    expect(result.upstreamCalls).toBe(2);
    expect(matches(await afterLook(store, result)).amazon).toBe("search");
    expect(toKeyed(fake.calls)).toEqual([]);
  });

  it("is asked after the answer with the secret set, and its link is stored", async () => {
    const { fake, store, paste } = setup(
      { ...HEALTHY, "https://keyed.test/": { body: "{}" } },
      { finders, secrets: { TEST_KEY: "s3cret" } },
    );
    const result = await paste(SPOTIFY_LINK);
    expect(result.upstreamCalls).toBe(2);
    expect(matches(await afterLook(store, result)).amazon).toBe("isrc");
    expect(toKeyed(fake.calls)).toEqual(["https://keyed.test/search?key=s3cret"]);
  });
});

describe("a finder whose secret the music app rejects", () => {
  it.each([401, 403])(
    "leaves the look not failed when the music app answers the key with %i: no re-check ten minutes later",
    async (status) => {
      let clock = testStart();
      const { fake, logged, store, paste } = setup(
        { ...HEALTHY, "https://keyed.test/": { status } },
        { finders, secrets: { TEST_KEY: "revoked" }, now: () => clock },
      );
      const first = await paste(SPOTIFY_LINK);
      expect(matches(await afterLook(store, first)).amazon).toBe("search");
      expect(logged).toContainEqual({ event: "key_rejected", finder: "keyed", status });
      expect(outcomes(logged).at(-1)).toMatchObject({ event: "looked", failed: false });

      const calls = fake.calls.length;
      clock += 11 * 60 * 1000;
      expect(await paste(SPOTIFY_LINK)).toMatchObject({ cached: true, upstreamCalls: 0, look: null });
      expect(fake.calls.length).toBe(calls);
    },
  );
});

const withKeyedSpotify = sourceMusicAppsWithSpotify((spotify) => ({ ...spotify, secrets: ["TEST_SPOTIFY_KEY"] }));

describe("a source music app that names a secret", () => {
  it.each([SPOTIFY_LINK, "https://spotify.link/AbCdEf"])(
    "refuses %s while the secret is unset, as it does a music app it can't read from, and asks nobody",
    async (pasted) => {
      const { fake, paste } = setup(HEALTHY, { sourceMusicApps: withKeyedSpotify });
      const error = await failureOf(paste(pasted));
      expect(error).toBeInstanceOf(Refusal);
      expect(error).toMatchObject({
        code: "notASourceMusicApp",
        values: { musicApp: "Spotify" },
        status: 422,
        pasteInstead: "songLink",
      });
      expect(fake.calls).toHaveLength(0);
    },
  );

  it("still takes a paste from another source music app", async () => {
    const { store, paste } = setup(HEALTHY, { sourceMusicApps: withKeyedSpotify });
    expect((await afterLook(store, await paste(DEEZER_LINK))).recording.isrc).toBe("GBARL0600786");
  });

  it("takes the paste with the secret set", async () => {
    const { store, paste } = setup(HEALTHY, {
      sourceMusicApps: withKeyedSpotify,
      secrets: { TEST_SPOTIFY_KEY: "key" },
    });
    expect((await afterLook(store, await paste(SPOTIFY_LINK))).recording.isrc).toBe("GBARL0600786");
  });
});

describe("a source music app that names a secret, on a re-check", () => {
  it("isn't asked again by the re-check of a bop it gave only a title for", async () => {
    let clock = testStart();
    const titleOnly: TrackMeta = {
      title: "Never Gonna Give You Up",
      artist: "",
      album: null,
      durationMs: null,
      artworkUrl: null,
      isrc: "GBARL0600786",
    };
    const spotify: MusicAppLink = {
      musicApp: "spotify",
      trackId: "4uLU6hMCjMI75M1A2tKUQC",
      url: SPOTIFY_LINK,
      match: "source",
    };
    const { bop } = await testBopStore(() => clock).recordPaste({
      source: { meta: titleOnly, link: spotify },
      links: [],
      details: {},
      failed: true,
      pastedLinks: [],
    });

    const { fake, logged, open } = setup(HEALTHY, { sourceMusicApps: withKeyedSpotify, now: () => clock });
    clock += 11 * 60 * 1000;
    const opened = await open(bop.recording.id);
    await opened!.look;
    await linesDrained();
    expect(fake.calls.filter((url) => url.startsWith("https://open.spotify.com/"))).toEqual([]);
    expect(outcomes(logged)).toEqual([expect.objectContaining({ event: "rechecked" })]);
  });
});

function fakeSpotify() {
  const read: Array<{ link: string; secrets: SecretValues }> = [];
  const fake = (spotify: SourceMusicApp): SourceMusicApp<"spotify"> => ({
    id: "spotify",
    secrets: ["FAKE_KEY"],
    links: spotify.links,
    async source(track, { fetcher, secrets }) {
      read.push({ link: track.canonical, secrets });
      const answer = await ask(fetcher, `https://fake.test/track/${track.id}`, { label: "Fake", read: "json" });
      if (answer.kind !== "answered") throw answer.error;
      return {
        meta: {
          title: "Never Gonna Give You Up",
          artist: "Rick Astley",
          album: null,
          durationMs: 213_573,
          artworkUrl: null,
          isrc: "GBARL0600786",
        },
        link: { musicApp: "spotify", trackId: track.id, url: track.canonical, match: "source" },
      };
    },
  });
  return { read, sourceMusicApps: sourceMusicAppsWithSpotify(fake) };
}

describe("a source music app handed in with its own source", () => {
  it("is what a paste is read by, with its secret by the name its entry gave", async () => {
    const { read, sourceMusicApps } = fakeSpotify();
    const routes = {
      ...HEALTHY,
      "https://fake.test/": { body: "{}" },
      "https://api.deezer.com/track/isrc:GBARL0600786": { body: deezerIsrcJson },
    };
    const { fake, store, paste } = setup(routes, {
      sourceMusicApps,
      secrets: { FAKE_KEY: "s3cret", OTHER_KEY: "other" },
    });
    const result = await paste(SPOTIFY_LINK);
    expect(read).toEqual([{ link: SPOTIFY_LINK, secrets: { FAKE_KEY: "s3cret" } }]);
    expect(fake.calls[0]).toBe("https://fake.test/track/4uLU6hMCjMI75M1A2tKUQC");
    expect(fake.calls.filter((url) => url.startsWith("https://open.spotify.com/"))).toEqual([]);
    const bop = await afterLook(store, result);
    expect(bop.links.find((link) => link.musicApp === "spotify")).toEqual({
      musicApp: "spotify",
      trackId: "4uLU6hMCjMI75M1A2tKUQC",
      url: SPOTIFY_LINK,
      match: "source",
    });
  });

  it("is refused while its secret is unset, and never read", async () => {
    const { read, sourceMusicApps } = fakeSpotify();
    const { fake, paste } = setup({ ...HEALTHY, "https://fake.test/": { body: "{}" } }, { sourceMusicApps });
    expect(await failureOf(paste(SPOTIFY_LINK))).toMatchObject({
      code: "notASourceMusicApp",
      values: { musicApp: "Spotify" },
    });
    expect(read).toEqual([]);
    expect(fake.calls).toHaveLength(0);
  });
});
