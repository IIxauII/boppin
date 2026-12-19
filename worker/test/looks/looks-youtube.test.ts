import { beforeEach, describe, expect, it } from "vitest";
import { Refusal } from "@boppin/paste";
import { resetBops, matches } from "../bops";
import { failureOf, HEALTHY, type Recorded } from "../helpers";
import deezerSearchBbcJson from "../fixtures/deezer-search-bbc.json?raw";
import youTubeOembedBbcJson from "../fixtures/youtube-oembed-bbc.json?raw";
import youTubeOembedRickJson from "../fixtures/youtube-oembed-rick-topic.json?raw";
import youTubeQuotaExceededJson from "../fixtures/youtube-quota-exceeded.json?raw";
import youTubeVideosBbcJson from "../fixtures/youtube-videos-bbc.json?raw";
import youTubeVideosRickJson from "../fixtures/youtube-videos-rick-topic.json?raw";
import { YOUTUBE_TEST_KEY } from "../youtube";
import { SPOTIFY_LINK } from "../song-links";
import { setup, afterLook, outcomes } from "./looks-setup";

beforeEach(resetBops);

const SECRETS = { YOUTUBE_API_KEY: YOUTUBE_TEST_KEY };
const TOPIC_LINK = "https://music.youtube.com/watch?v=-aIiQj79b6Q";
const OEMBED = "https://www.youtube.com/oembed";
const VIDEOS = "https://www.googleapis.com/youtube/v3/videos";
const ROUTES: Record<string, Recorded> = {
  ...HEALTHY,
  [OEMBED]: { body: youTubeOembedRickJson },
  [VIDEOS]: { body: youTubeVideosRickJson },
};

const toYouTube = (calls: readonly string[]) => calls.filter((url) => url.startsWith(OEMBED) || url.startsWith(VIDEOS));

describe("pasting a YouTube Music song (recorded oEmbed answers)", () => {
  it.each([TOPIC_LINK, "https://youtu.be/-aIiQj79b6Q?si=AbCdEfGh123", "https://www.youtube.com/watch?v=-aIiQj79b6Q"])(
    "makes a bop from %s with the ISRC of Deezer's match, and the pasted video as its YouTube Music real link",
    async (pasted) => {
      const { fake, logged, store, paste } = setup(ROUTES, { secrets: SECRETS });
      const result = await paste(pasted);
      expect(result.bop.recording).toMatchObject({
        isrc: "GBARL0600786",
        title: "Never Gonna Give You Up",
        artist: "Rick Astley",
        durationMs: 213_000,
      });
      expect(result.bop.recording.artworkUrl).toMatch(/^https:\/\/[^/]+\.dzcdn\.net\//u);
      expect(result.bop.links.find((link) => link.musicApp === "youtube")).toEqual({
        musicApp: "youtube",
        trackId: "-aIiQj79b6Q",
        url: TOPIC_LINK,
        match: "source",
      });
      expect(matches(result.bop)).toMatchObject({ youtube: "source", deezer: "fuzzy" });
      expect(fake.calls).toEqual([
        `${OEMBED}?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D-aIiQj79b6Q`,
        `${VIDEOS}?part=contentDetails&id=-aIiQj79b6Q`,
        "https://api.deezer.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up&limit=15",
      ]);
      expect(outcomes(logged)).toEqual([
        expect.objectContaining({ event: "made", source: "youtube", isrc: "GBARL0600786" }),
      ]);
      await afterLook(store, result);
    },
  );

  it("answers the same video pasted again, in another form, from the stored bop without asking YouTube", async () => {
    const { fake, store, paste } = setup(ROUTES, { secrets: SECRETS });
    const first = await paste(TOPIC_LINK);
    await afterLook(store, first);
    expect(await paste("https://youtu.be/-aIiQj79b6Q")).toMatchObject({
      bop: { recording: { id: first.bop.recording.id } },
      cached: true,
      upstreamCalls: 0,
    });
    expect(toYouTube(fake.calls)).toHaveLength(2);
  });
});

describe("joining a bop with a YouTube Music song", () => {
  it("joins the bop its ISRC leads to, keeping that bop's details and taking the pasted video as its YouTube Music link", async () => {
    const { logged, store, paste } = setup(ROUTES, { secrets: SECRETS });
    const first = await afterLook(store, await paste(SPOTIFY_LINK));
    expect(first.links.find((link) => link.musicApp === "youtube")).toMatchObject({ match: "search" });

    const joined = await paste(TOPIC_LINK);
    expect(joined.bop.recording).toEqual(first.recording);
    expect(joined.bop.links.find((link) => link.musicApp === "youtube")).toEqual({
      musicApp: "youtube",
      trackId: "-aIiQj79b6Q",
      url: TOPIC_LINK,
      match: "source",
    });
    expect(outcomes(logged).at(-1)).toMatchObject({ event: "joined", id: first.recording.id, source: "youtube" });
  });
});

describe("a YouTube Music song that makes no bop", () => {
  it("says boppin couldn't find the song for a video that isn't one the ISRC sources find, and stores nothing", async () => {
    const BBC_LINK = "https://www.youtube.com/watch?v=XGxIE1hr0w4";
    const routes = {
      ...ROUTES,
      [OEMBED]: { body: youTubeOembedBbcJson },
      [VIDEOS]: { body: youTubeVideosBbcJson },
      "https://api.deezer.com/search": { body: deezerSearchBbcJson },
    };
    const { store, paste } = setup(routes, { secrets: SECRETS });
    const error = await failureOf(paste(BBC_LINK));
    expect(error).toMatchObject({ code: "songNotFound", status: 404, values: {} });
    expect(await store.find({ pastedLink: "https://music.youtube.com/watch?v=XGxIE1hr0w4" })).toBeNull();
  });

  it("refuses a YouTube Music paste while YouTube Music is switched off, as it does a music app it can't read from, and asks nobody", async () => {
    const { fake, paste } = setup(ROUTES);
    const error = await failureOf(paste(TOPIC_LINK));
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({
      code: "notASourceMusicApp",
      values: { musicApp: "YouTube Music" },
      status: 422,
      pasteInstead: "songLink",
    });
    expect(fake.calls).toHaveLength(0);
  });

  it("says a music service isn't answering when YouTube Music's day's quota is spent, and makes no bop", async () => {
    const { store, paste } = setup(
      { ...ROUTES, [VIDEOS]: { status: 403, body: youTubeQuotaExceededJson } },
      { secrets: SECRETS },
    );
    const error = await failureOf(paste(TOPIC_LINK));
    expect(error).toMatchObject({ code: "musicAppNotAnswering", status: 502, values: {} });
    expect(await store.find({ isrcs: ["GBARL0600786"] })).toBeNull();
  });
});
