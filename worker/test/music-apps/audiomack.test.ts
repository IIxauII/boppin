import { describe, expect, it } from "vitest";
import { Refusal } from "@boppin/paste";
import { audiomackLook } from "../../src/music-apps/audiomack";
import oembedJson from "../fixtures/audiomack-oembed.json?raw";
import notFoundHtml from "../fixtures/audiomack-oembed-notfound.html?raw";
import { pastedSong, recordedFetcher, type Recorded } from "../helpers";

const OEMBED = "https://creators.audiomack.com/oembed";

function audiomack(answer: Recorded) {
  const fake = recordedFetcher({ [OEMBED]: answer });
  return { fake, look: audiomackLook(fake.fetch) };
}

const pasted = (url: string) => pastedSong("audiomack", url);

const edited = (changes: Readonly<Record<string, unknown>>) =>
  JSON.stringify({ ...JSON.parse(oembedJson), ...changes });

describe("Audiomack look: the pasted song (recorded oEmbed)", () => {
  it("reads the song from one oEmbed call, and links to the song's own link, not the pasted alias", async () => {
    const { fake, look } = audiomack({ body: oembedJson });
    const { meta, link } = await look.source(pasted("https://audiomack.com/burna-boy/song/last-last"));
    expect(meta).toEqual({
      title: "Last Last",
      artist: "Burna Boy",
      album: "Love, Damini",
      durationMs: null,
      artworkUrl: "https://i.audiomack.com/burna-boy/3f53fd5249.webp",
      isrc: null,
      noLength: true,
    });
    expect(link).toEqual({
      musicApp: "audiomack",
      trackId: "burna-boy/last-last-africa",
      url: "https://audiomack.com/burna-boy/song/last-last-africa",
      match: "source",
    });
    expect(fake.calls).toEqual([
      `${OEMBED}?format=json&url=https%3A%2F%2Faudiomack.com%2Fburna-boy%2Fsong%2Flast-last`,
    ]);
  });

  it.each([
    "https://evil.example/burna-boy/song/last-last-africa",
    "https://audiomack.com/burna-boy/album/love-damini",
    "http://audiomack.com/burna-boy/song/last-last-africa",
    7,
  ])("keeps the pasted link when the answer's link is %j", async (url) => {
    const { look } = audiomack({ body: edited({ url }) });
    const { link } = await look.source(pasted("https://audiomack.com/burna-boy/song/last-last"));
    expect(link).toEqual({
      musicApp: "audiomack",
      trackId: "burna-boy/last-last",
      url: "https://audiomack.com/burna-boy/song/last-last",
      match: "source",
    });
  });

  it("gives no album for a song that names none", async () => {
    const { look } = audiomack({ body: edited({ album: "" }) });
    expect((await look.source(pasted("https://audiomack.com/burna-boy/song/last-last"))).meta.album).toBeNull();
  });
});

describe("Audiomack look: a song that can't be read", () => {
  it("says Audiomack has no such song when oEmbed answers 404", async () => {
    const { look } = audiomack({ status: 404, body: notFoundHtml });
    const error = await look
      .source(pasted("https://audiomack.com/burna-boy/song/no-such-song-xyz"))
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({ code: "musicAppHasNoSong", values: { musicApp: "Audiomack" } });
  });

  it("fails as a music app failure, not a message for the user, when oEmbed answers 500", async () => {
    const { look } = audiomack({ status: 500 });
    const error = await look
      .source(pasted("https://audiomack.com/burna-boy/song/last-last"))
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(Refusal);
  });

  it("fails as a music app failure when the answer has no title", async () => {
    const { look } = audiomack({ body: edited({ title: "" }) });
    await expect(look.source(pasted("https://audiomack.com/burna-boy/song/last-last"))).rejects.not.toBeInstanceOf(
      Refusal,
    );
  });
});
