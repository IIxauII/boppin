import { describe, expect, it } from "vitest";
import { PasteError } from "../../src/lib/errors";
import { parseLink, type TrackRef } from "../../src/lib/parse-url";
import { audiomackLook } from "../../src/apps/audiomack";
import oembedJson from "../fixtures/audiomack-oembed.json?raw";
import notFoundHtml from "../fixtures/audiomack-oembed-notfound.html?raw";
import { recordedFetcher, type Recorded } from "../helpers";

const OEMBED = "https://creators.audiomack.com/oembed";

function audiomack(answer: Recorded) {
  const fake = recordedFetcher({ [OEMBED]: answer });
  return { fake, look: audiomackLook(fake.fetch) };
}

const pasted = (url: string) => parseLink(url) as TrackRef & { provider: "audiomack" };

const edited = (changes: Record<string, unknown>) => JSON.stringify({ ...JSON.parse(oembedJson), ...changes });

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
    expect(link).toEqual({ provider: "audiomack", providerId: "burna-boy/last-last-africa", url: "https://audiomack.com/burna-boy/song/last-last-africa", match: "source" });
    expect(fake.calls).toEqual([`${OEMBED}?format=json&url=https%3A%2F%2Faudiomack.com%2Fburna-boy%2Fsong%2Flast-last`]);
  });

  it("says Audiomack has no such song when oEmbed answers 404", async () => {
    const { look } = audiomack({ status: 404, body: notFoundHtml });
    const error = await look.source(pasted("https://audiomack.com/burna-boy/song/no-such-song-xyz")).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PasteError);
    expect(error).toMatchObject({ code: "not_found", message: "Audiomack doesn't have a song at that link." });
  });

  it("fails as an app failure, not a message for the user, when oEmbed answers 500", async () => {
    const { look } = audiomack({ status: 500 });
    const error = await look.source(pasted("https://audiomack.com/burna-boy/song/last-last")).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(PasteError);
  });

  it("fails as an app failure when the answer has no title", async () => {
    const { look } = audiomack({ body: edited({ title: "" }) });
    await expect(look.source(pasted("https://audiomack.com/burna-boy/song/last-last"))).rejects.not.toBeInstanceOf(PasteError);
  });

  it.each(["https://evil.example/burna-boy/song/last-last-africa", "https://audiomack.com/burna-boy/album/love-damini", "http://audiomack.com/burna-boy/song/last-last-africa", 7])(
    "keeps the pasted link when the answer's link is %j",
    async (url) => {
      const { look } = audiomack({ body: edited({ url }) });
      const { link } = await look.source(pasted("https://audiomack.com/burna-boy/song/last-last"));
      expect(link).toEqual({ provider: "audiomack", providerId: "burna-boy/last-last", url: "https://audiomack.com/burna-boy/song/last-last", match: "source" });
    },
  );

  it("gives no album for a song that names none", async () => {
    const { look } = audiomack({ body: edited({ album: "" }) });
    expect((await look.source(pasted("https://audiomack.com/burna-boy/song/last-last"))).meta.album).toBeNull();
  });
});
