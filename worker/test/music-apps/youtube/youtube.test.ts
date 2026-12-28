import { describe, expect, it } from "vitest";
import { BudgetSpent, NotAnswered } from "../../../src/http/errors";
import { Refusal } from "@boppin/paste";
import { canSearchYouTube, findYouTubeLink, youTubeLook } from "../../../src/music-apps/youtube/youtube";
import type { Fetcher, TrackMeta } from "../../../src/lib/types";
import keyInvalidJson from "../../fixtures/youtube-key-invalid.json?raw";
import oembedBbcJson from "../../fixtures/youtube-oembed-bbc.json?raw";
import oembedNotFoundText from "../../fixtures/youtube-oembed-notfound.txt?raw";
import oembedRickTopicJson from "../../fixtures/youtube-oembed-rick-topic.json?raw";
import quotaExceededJson from "../../fixtures/youtube-quota-exceeded.json?raw";
import searchNoneJson from "../../fixtures/youtube-search-none.json?raw";
import searchRick from "../../fixtures/youtube-search-rick.json";
import searchRickJson from "../../fixtures/youtube-search-rick.json?raw";
import videosBbcJson from "../../fixtures/youtube-videos-bbc.json?raw";
import videosNoneJson from "../../fixtures/youtube-videos-none.json?raw";
import videosRickJson from "../../fixtures/youtube-videos-rick.json?raw";
import videosRickTopicJson from "../../fixtures/youtube-videos-rick-topic.json?raw";
import { pastedSong, recordedFetcher, type Recorded } from "../../helpers";

const SEARCH = "https://www.googleapis.com/youtube/v3/search";

const VIDEOS = "https://www.googleapis.com/youtube/v3/videos";

const SECRETS = { YOUTUBE_API_KEY: "test-key" };

const RICK: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: "Whenever You Need Somebody",
  durationMs: 213_573,
  artworkUrl: null,
  isrc: "GBARL0600786",
};

const noLog = () => {};

const VIDEOS_RICK: Recorded = { body: videosRickJson };

const VIDEOS_RICK_TOPIC: Recorded = { body: videosRickTopicJson };

function youtube(search: Recorded, videos = VIDEOS_RICK) {
  return recordedFetcher({ [SEARCH]: search, [VIDEOS]: videos });
}

function notingKeys(fetcher: Fetcher): {
  fetch: Fetcher;
  keys: (string | null)[];
  redirects: RequestInit["redirect"][];
} {
  const keys: (string | null)[] = [];
  const redirects: RequestInit["redirect"][] = [];
  return {
    keys,
    redirects,
    fetch: (url, init) => {
      keys.push(new Headers(init?.headers).get("X-goog-api-key"));
      redirects.push(init?.redirect);
      return fetcher(url, init);
    },
  };
}

const OEMBED = "https://www.youtube.com/oembed";

const TOPIC_LINK = "https://music.youtube.com/watch?v=-aIiQj79b6Q";

function pasted(url: string) {
  return pastedSong("youtube", url);
}

function pastedFrom(oembed: Recorded, videos = VIDEOS_RICK_TOPIC) {
  const fake = recordedFetcher({ [OEMBED]: oembed, [VIDEOS]: videos });
  const events: Record<string, unknown>[] = [];
  const look = youTubeLook(fake.fetch, SECRETS, (entry) => void events.push(entry));
  return { fake, events, source: (url = TOPIC_LINK) => look.source(pasted(url)) };
}

describe("YouTube Music search finder: the hit it takes", () => {
  it("finds the artist's Topic upload, matched on title, artist and length, as a YouTube Music link", async () => {
    const fake = youtube({ body: searchRickJson });
    expect(await findYouTubeLink(fake.fetch, RICK, SECRETS, noLog)).toEqual({
      musicApp: "youtube",
      trackId: "rickTopic01",
      url: "https://music.youtube.com/watch?v=rickTopic01",
      match: "fuzzy",
    });
  });

  it("takes no music video or re-upload, only a Topic channel's", async () => {
    const items: ReadonlyArray<{ readonly snippet: { readonly channelTitle: string } }> = searchRick.items;
    const officialOnly = items.filter((item) => !item.snippet.channelTitle.endsWith(" - Topic"));
    const fake = youtube({ body: JSON.stringify({ ...searchRick, items: officialOnly }) });
    expect(await findYouTubeLink(fake.fetch, RICK, SECRETS, noLog)).toBeNull();
    expect(fake.calls).toHaveLength(1);
  });

  it("finds nothing when the Topic upload's length is off by more than the fuzzy rule allows", async () => {
    const fake = youtube({ body: searchRickJson });
    expect(await findYouTubeLink(fake.fetch, { ...RICK, durationMs: 240_000 }, SECRETS, noLog)).toBeNull();
  });

  it("matches a song credited to several artists on the Topic channel of the first", async () => {
    const fake = youtube({ body: searchRickJson });
    expect(
      await findYouTubeLink(fake.fetch, { ...RICK, artist: "Rick Astley, Rickroll Choir" }, SECRETS, noLog),
    ).toMatchObject({ trackId: "rickTopic01" });
  });
});

describe("YouTube Music search finder: what it asks YouTube", () => {
  it("searches videos in Germany for the artist and title, then reads only the Topic hits", async () => {
    const fake = youtube({ body: searchRickJson });
    await findYouTubeLink(fake.fetch, { ...RICK, title: "Never Gonna Give You Up (2022 Remaster)" }, SECRETS, noLog);

    const [search, videos] = fake.calls.map((call) => new URL(call));
    expect(Object.fromEntries(search!.searchParams)).toEqual({
      part: "snippet",
      type: "video",
      regionCode: "DE",
      maxResults: "10",
      q: "Rick Astley Never Gonna Give You Up",
    });
    expect(Object.fromEntries(videos!.searchParams)).toEqual({
      part: "snippet,contentDetails",
      id: "coverTopic1,rickTopic01",
    });
  });

  it("sends the key in a header, not in the URL, with manual redirects", async () => {
    const { fetch, keys, redirects } = notingKeys(youtube({ body: searchRickJson }).fetch);
    await findYouTubeLink(fetch, RICK, SECRETS, noLog);
    expect(keys).toEqual(["test-key", "test-key"]);
    expect(redirects).toEqual(["manual", "manual"]);
  });

  it("finds nothing, with one call, when the search has no hits", async () => {
    const fake = youtube({ body: searchNoneJson });
    expect(await findYouTubeLink(fake.fetch, RICK, SECRETS, noLog)).toBeNull();
    expect(fake.calls).toHaveLength(1);
  });

  it("runs only on a song with an artist and a length", () => {
    expect(canSearchYouTube(RICK)).toBe(true);
    expect(canSearchYouTube({ ...RICK, durationMs: null, noLength: true })).toBe(false);
    expect(canSearchYouTube({ ...RICK, artist: "" })).toBe(false);
  });
});

describe("YouTube Music search finder: a call YouTube refuses, or doesn't answer", () => {
  it.each([
    ["the key is rejected", { status: 400, body: keyInvalidJson }, "key_rejected"],
    ["the day's quota is spent", { status: 403, body: quotaExceededJson }, "youtube_refused"],
  ])("answers no call made when %s", async (_, refused: Recorded, event) => {
    const events: Record<string, unknown>[] = [];
    const fake = youtube(refused);
    await expect(findYouTubeLink(fake.fetch, RICK, SECRETS, (entry) => void events.push(entry))).rejects.toBeInstanceOf(
      NotAnswered,
    );
    expect(events).toEqual([{ event, finder: "youtube", call: "YouTube search", status: refused.status }]);
  });

  it("says the budget is spent only when YouTube says the quota is", async () => {
    await expect(
      findYouTubeLink(youtube({ status: 403, body: quotaExceededJson }).fetch, RICK, SECRETS, noLog),
    ).rejects.toBeInstanceOf(BudgetSpent);
    const forbidden = quotaExceededJson.replace('"quotaExceeded"', '"forbidden"');
    for (const refused of [{ status: 403, body: forbidden }, { status: 400, body: keyInvalidJson }, { status: 429 }]) {
      const thrown = await findYouTubeLink(youtube(refused).fetch, RICK, SECRETS, noLog).catch(
        (error: unknown) => error,
      );
      expect(thrown).toBeInstanceOf(NotAnswered);
      expect(thrown).not.toBeInstanceOf(BudgetSpent);
    }
  });

  it("answers no call made when the video details are refused after the search, and not budget spent: the search counted", async () => {
    const fake = youtube({ body: searchRickJson }, { status: 403, body: quotaExceededJson });
    const thrown = await findYouTubeLink(fake.fetch, RICK, SECRETS, noLog).catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(NotAnswered);
    expect(thrown).not.toBeInstanceOf(BudgetSpent);
  });

  it("fails when YouTube doesn't answer", async () => {
    const fake = youtube({ status: 503 });
    await expect(findYouTubeLink(fake.fetch, RICK, SECRETS, noLog)).rejects.toThrow("YouTube search answered 503");
  });
});

describe("YouTube Music look: the pasted song (recorded oEmbed)", () => {
  it("reads the title and the Topic channel's artist from oEmbed, the length from the video's details, and keeps the paste as the YouTube Music link", async () => {
    const { fake, source } = pastedFrom({ body: oembedRickTopicJson });
    const { meta, link } = await source("https://youtu.be/-aIiQj79b6Q?si=AbCdEfGh123");
    expect(meta).toEqual({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      album: null,
      durationMs: 213_000,
      artworkUrl: null,
      isrc: null,
    });
    expect(link).toEqual({ musicApp: "youtube", trackId: "-aIiQj79b6Q", url: TOPIC_LINK, match: "source" });
    expect(fake.calls).toEqual([
      `${OEMBED}?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D-aIiQj79b6Q`,
      `${VIDEOS}?part=contentDetails&id=-aIiQj79b6Q`,
    ]);
  });

  it("takes a channel that isn't a Topic channel as the artist, as it is", async () => {
    const { source } = pastedFrom({ body: oembedBbcJson }, { body: videosBbcJson });
    const { meta } = await source("https://www.youtube.com/watch?v=XGxIE1hr0w4");
    expect(meta).toMatchObject({
      title: "Never Gonna Give You Up | Rick Astley Rocks New Year's Eve - BBC",
      artist: "BBC",
      durationMs: 221_000,
    });
  });

  it("sends the key to the video's details in a header with manual redirects, and none to oEmbed", async () => {
    const fake = recordedFetcher({ [OEMBED]: { body: oembedRickTopicJson }, [VIDEOS]: VIDEOS_RICK_TOPIC });
    const { fetch, keys, redirects } = notingKeys(fake.fetch);
    await youTubeLook(fetch, SECRETS, noLog).source(pasted(TOPIC_LINK));
    expect(keys).toEqual([null, "test-key"]);
    expect(redirects).toEqual([undefined, "manual"]);
  });
});

describe("YouTube Music look: no song at the link", () => {
  it.each([
    ["no video has the ID", { status: 404, body: oembedNotFoundText }],
    ["the ID is malformed", { status: 400, body: "Bad Request" }],
    ["the video is private or can't be embedded", { status: 401, body: "Unauthorized" }],
  ])(
    "says YouTube Music has no song at the link when %s, without spending a unit on its details",
    async (_, oembed: Recorded) => {
      const { fake, source } = pastedFrom(oembed);
      const error = await source().catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(Refusal);
      expect(error).toMatchObject({ code: "musicAppHasNoSong", values: { musicApp: "YouTube Music" } });
      expect(fake.calls).toHaveLength(1);
    },
  );

  it("says YouTube Music has no song at the link when the video's details list no video", async () => {
    const { source } = pastedFrom({ body: oembedRickTopicJson }, { body: videosNoneJson });
    await expect(source()).rejects.toMatchObject({ code: "musicAppHasNoSong", values: { musicApp: "YouTube Music" } });
  });
});

describe("YouTube Music look: a call that fails", () => {
  it.each([
    ["the key is rejected", { status: 400, body: keyInvalidJson }, "key_rejected"],
    ["the day's quota is spent", { status: 403, body: quotaExceededJson }, "youtube_refused"],
  ])("says a music service isn't answering when %s, and logs it once", async (_, refused: Recorded, event) => {
    const { events, source } = pastedFrom({ body: oembedRickTopicJson }, refused);
    const error = await source().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({ code: "musicAppNotAnswering", values: {} });
    expect(events).toEqual([{ event, source: "youtube", call: "YouTube videos", status: refused.status }]);
  });

  it.each([
    ["oEmbed answers 500", { status: 500 }, { body: videosRickTopicJson }],
    [
      "oEmbed answers without a title",
      { body: JSON.stringify({ ...JSON.parse(oembedRickTopicJson), title: "" }) },
      { body: videosRickTopicJson },
    ],
    ["the video's details answer 503", { body: oembedRickTopicJson }, { status: 503 }],
  ])(
    "fails as a music app failure, not a message for the user, when %s",
    async (_, oembed: Recorded, videos: Recorded) => {
      const { source } = pastedFrom(oembed, videos);
      const error = await source().catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(Refusal);
    },
  );
});
