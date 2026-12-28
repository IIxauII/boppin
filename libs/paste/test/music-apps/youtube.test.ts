import { describe, expect, it } from "vitest";
import { parseLink } from "../../src";
import { errorOf } from "../pastes.ts";

describe("parseLink: YouTube Music", () => {
  it.each([
    "https://music.youtube.com/watch?v=-aIiQj79b6Q",
    "https://music.youtube.com/watch?v=-aIiQj79b6Q&si=AbCdEfGh123&list=RDAMVM-aIiQj79b6Q",
    "https://www.youtube.com/watch?v=-aIiQj79b6Q",
    "https://youtube.com/watch?v=-aIiQj79b6Q&t=42s",
    "https://m.youtube.com/watch?v=-aIiQj79b6Q",
    "https://youtu.be/-aIiQj79b6Q",
    "https://youtu.be/-aIiQj79b6Q?si=AbCdEfGh123",
    "music.youtube.com/watch?v=-aIiQj79b6Q",
    "Listen: https://music.youtube.com/watch?v=-aIiQj79b6Q.",
  ])("reads the video from %s, keyed as its YouTube Music link", (input) => {
    expect(parseLink(input)).toEqual({
      kind: "track",
      musicApp: "youtube",
      id: "-aIiQj79b6Q",
      storefront: null,
      canonical: "https://music.youtube.com/watch?v=-aIiQj79b6Q",
    });
  });

  it.each([
    "https://music.youtube.com/playlist?list=OLAK5uy_kXyz0123456789abcdefghijklmnopq",
    "https://www.youtube.com/playlist?list=PL0123456789",
    "https://music.youtube.com/browse/MPREb_0123456789a",
    "https://music.youtube.com/channel/UCwZEU0wAwIyZb4x5G_KJp2w",
    "https://www.youtube.com/@RickAstleyYT",
  ])("refuses %s as not a single song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "notASong", status: 422 });
  });

  it.each([
    "https://music.youtube.com/",
    "https://music.youtube.com/watch",
    "https://music.youtube.com/watch?v=short",
    "https://www.youtube.com/watch?v=-aIiQj79b6Q0",
    "https://youtu.be/",
    "https://music.youtube.com/search?q=never+gonna",
  ])("says %s doesn't point to a song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "notASongLink", values: { musicApp: "YouTube Music" } });
  });

  it.each(["https://.youtube.com/watch?v=-aIiQj79b6Q", "https://a..youtube.com/watch?v=-aIiQj79b6Q"])(
    "doesn't take %s for YouTube Music",
    (input) => {
      expect(errorOf(input)).toMatchObject({ code: "unknownSite", values: {} });
    },
  );
});
