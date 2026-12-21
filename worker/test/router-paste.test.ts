import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import deezerSearchNoneJson from "./fixtures/deezer-search-none.json?raw";
import deezerTrack from "./fixtures/deezer-track.json";
import { HEALTHY, madeId, recordedFetcher } from "./helpers";
import { linesDrained } from "./lines";
import { musicBrainzCalls, musicBrainzSearches } from "./musicbrainz";
import { SPOTIFY_LINK, DEEZER_LINK } from "./song-links";
import { setup, paste, postPaste } from "./router-setup";

beforeEach(resetBops);

describe("a paste of a new song", () => {
  it("says it is a cache MISS and how many calls were made before the answer", async () => {
    const { request } = setup();
    const response = await postPaste(request, `${SPOTIFY_LINK}?si=abc`);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Boppin-Cache")).toBe("MISS");
    expect(response.headers.get("X-Boppin-Upstream-Calls")).toBe("2");
  });

  it("is refused when neither Deezer's search nor MusicBrainz's finds the song", async () => {
    const { request } = setup(
      recordedFetcher({ ...HEALTHY, "https://api.deezer.com/search": { body: deezerSearchNoneJson } }).fetch,
    );
    const response = await postPaste(request, SPOTIFY_LINK);
    expect(musicBrainzSearches).toHaveLength(1);
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ refusal: { code: "songNotFound" } });
  });
});

describe("a paste of a song boppin has a bop of", () => {
  it("answers a repeated paste as a cache HIT with no upstream calls", async () => {
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    const again = await postPaste(request, `${SPOTIFY_LINK}?si=another-share-token`);
    expect(await madeId(again)).toBe(id);
    expect(again.headers.get("X-Boppin-Cache")).toBe("HIT");
    expect(again.headers.get("X-Boppin-Upstream-Calls")).toBe("0");
  });

  it("joins the bop that holds a pasted Deezer track's ISRC under another track ID, with one upstream call and no look after the answer", async () => {
    const otherId = {
      ...deezerTrack,
      id: 999,
      link: "https://www.deezer.com/track/999",
    };
    const fake = recordedFetcher({ ...HEALTHY, "https://api.deezer.com/track/999": { body: JSON.stringify(otherId) } });
    const { request, settled } = setup(fake.fetch);
    const id = await paste(request, DEEZER_LINK);
    await settled();
    await linesDrained();
    const calls = fake.calls.length;
    const asked = musicBrainzCalls.length;

    const again = await postPaste(request, "https://www.deezer.com/track/999");
    expect(await madeId(again)).toBe(id);
    expect(again.headers.get("X-Boppin-Cache")).toBe("MISS");
    expect(again.headers.get("X-Boppin-Upstream-Calls")).toBe("1");
    await settled();
    await linesDrained();
    expect(fake.calls.slice(calls)).toEqual(["https://api.deezer.com/track/999"]);
    expect(musicBrainzCalls).toHaveLength(asked);

    const repeated = await postPaste(request, "https://www.deezer.com/track/999");
    expect(await madeId(repeated)).toBe(id);
    expect(repeated.headers.get("X-Boppin-Cache")).toBe("HIT");
  });
});
