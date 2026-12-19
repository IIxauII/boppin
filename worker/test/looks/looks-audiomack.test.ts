import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "../bops";
import audiomackOembedJson from "../fixtures/audiomack-oembed.json?raw";
import deezerSearchLastLastJson from "../fixtures/deezer-search-last-last.json?raw";
import { failureOf, type Recorded } from "../helpers";
import { NO_APPLE_MATCH, setup, afterLook, outcomes } from "./looks-setup";

beforeEach(resetBops);

const audiomack = (oembed = audiomackOembedJson): Record<string, Recorded> => ({
  "https://creators.audiomack.com/oembed": { body: oembed },
  "https://api.deezer.com/search": { body: deezerSearchLastLastJson },
  "https://itunes.apple.com/search": { body: NO_APPLE_MATCH },
});

const ALIAS = "https://audiomack.com/burna-boy/song/last-last";

describe("pasting an Audiomack song", () => {
  const OWN_LINK = "https://audiomack.com/burna-boy/song/last-last-africa";

  it("makes a bop from Deezer's match on title, artist and album, with the song's own link as Audiomack's real link", async () => {
    const { fake, logged, store, paste } = setup(audiomack());
    const result = await paste(ALIAS);
    const { bop } = result;
    expect(bop.recording).toMatchObject({
      title: "Last Last",
      artist: "Burna Boy",
      album: "Love, Damini",
      isrc: "USAT22204901",
      durationMs: 172_000,
    });
    expect(bop.recording.artworkUrl).toBe("https://i.audiomack.com/burna-boy/3f53fd5249.webp");
    expect(bop.links.find((link) => link.musicApp === "audiomack")).toEqual({
      musicApp: "audiomack",
      trackId: "burna-boy/last-last-africa",
      url: OWN_LINK,
      match: "source",
    });
    expect(bop.links.find((link) => link.musicApp === "deezer")).toMatchObject({
      url: "https://www.deezer.com/track/1814473417",
      match: "fuzzy",
    });
    expect(fake.calls).toEqual([
      "https://creators.audiomack.com/oembed?format=json&url=https%3A%2F%2Faudiomack.com%2Fburna-boy%2Fsong%2Flast-last",
      "https://api.deezer.com/search?q=Burna%20Boy%20Last%20Last&limit=15",
    ]);
    expect(outcomes(logged)).toEqual([
      expect.objectContaining({ event: "made", source: "audiomack", isrc: "USAT22204901" }),
    ]);
    await afterLook(store, result);
  });

  it("answers the song's own link from the bop its alias made", async () => {
    const { fake, store, paste } = setup(audiomack());
    const first = await paste(ALIAS);
    await afterLook(store, first);
    const calls = fake.calls.length;
    expect(await paste(OWN_LINK)).toMatchObject({
      bop: { recording: { id: first.bop.recording.id } },
      cached: true,
      upstreamCalls: 0,
    });
    expect(fake.calls).toHaveLength(calls);
  });
});

describe("an Audiomack link that makes no bop", () => {
  it("finds no ISRC when the album differs from every candidate's, and says boppin couldn't find the song", async () => {
    const otherAlbum = JSON.stringify({ ...JSON.parse(audiomackOembedJson), album: "Twice as Tall" });
    const { store, paste } = setup(audiomack(otherAlbum));
    expect(await failureOf(paste(ALIAS))).toMatchObject({ code: "songNotFound", status: 404, values: {} });
    expect(await store.find({ pastedLink: ALIAS })).toBeNull();
  });

  it.each(["https://audiomack.com/burna-boy/album/love-damini", "https://audiomack.com/burna-boy/playlist/hits"])(
    "refuses %s as unsupported, asking nobody",
    async (pasted) => {
      const { fake, paste } = setup(audiomack());
      expect(await failureOf(paste(pasted))).toMatchObject({ code: "notASong", status: 422 });
      expect(fake.calls).toHaveLength(0);
    },
  );
});
