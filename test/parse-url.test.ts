import { describe, expect, it } from "vitest";
import { PasteError } from "../src/lib/errors";
import { findTrackUrl, parseLink } from "../src/lib/parse-url";

const SPOTIFY_ID = "4uLU6hMCjMI75M1A2tKUQC";

function errorOf(input: string): PasteError {
  try {
    parseLink(input);
  } catch (error) {
    if (error instanceof PasteError) return error;
    throw error;
  }
  throw new Error(`expected "${input}" to be rejected`);
}

describe("parseLink: Spotify", () => {
  it.each([
    `https://open.spotify.com/track/${SPOTIFY_ID}`,
    `https://open.spotify.com/track/${SPOTIFY_ID}?si=abc123def456`,
    `https://open.spotify.com/intl-de/track/${SPOTIFY_ID}?si=abc`,
    `https://open.spotify.com/embed/track/${SPOTIFY_ID}`,
    `http://open.spotify.com/track/${SPOTIFY_ID}/`,
    `open.spotify.com/track/${SPOTIFY_ID}`,
    `spotify:track:${SPOTIFY_ID}`,
    `  https://open.spotify.com/track/${SPOTIFY_ID}\n`,
    `Check out this song! https://open.spotify.com/track/${SPOTIFY_ID}?si=x`,
  ])("reads the track from %s", (input) => {
    expect(parseLink(input)).toEqual({
      kind: "track",
      provider: "spotify",
      id: SPOTIFY_ID,
      storefront: null,
      canonical: `https://open.spotify.com/track/${SPOTIFY_ID}`,
    });
  });

  it.each([
    `Listen to this: https://open.spotify.com/track/${SPOTIFY_ID}.`,
    `(https://open.spotify.com/track/${SPOTIFY_ID})`,
    `Have you heard https://open.spotify.com/track/${SPOTIFY_ID}?si=abc?!`,
    `https://open.spotify.com/track/${SPOTIFY_ID}, it's great`,
  ])("ignores punctuation around the link in %j", (input) => {
    expect(parseLink(input)).toMatchObject({ provider: "spotify", id: SPOTIFY_ID });
  });

  it.each(["https://spotify.link/AbCdEf123", "https://spotify.link/AbCdEf123?si=1", "https://spotify.app.link/AbCdEf123"])(
    "treats %s as a short link to follow",
    (input) => {
      expect(parseLink(input)).toEqual({ kind: "short", provider: "spotify", url: input.split("?")[0], canonical: input.split("?")[0] });
    },
  );

  it("rejects albums, playlists and artists with a clear message", () => {
    for (const type of ["album", "playlist", "artist"]) {
      const error = errorOf(`https://open.spotify.com/${type}/6N9PS4QXF1D0OWPk0Sxtb4`);
      expect(error.code).toBe("unsupported_type");
      expect(error.message).toMatch(/single songs/);
    }
    expect(errorOf("spotify:album:6N9PS4QXF1D0OWPk0Sxtb4").code).toBe("unsupported_type");
  });
});

describe("parseLink: Apple Music", () => {
  it.each([
    ["https://music.apple.com/de/album/never-gonna-give-you-up/1559523357?i=1559523359", "de"],
    ["https://music.apple.com/us/album/never-gonna-give-you-up/1559523357?i=1559523359&uo=4", "us"],
    ["https://music.apple.com/de/album/1559523357?i=1559523359", "de"],
    ["https://music.apple.com/de/song/never-gonna-give-you-up/1559523359", "de"],
    ["https://music.apple.com/gb/song/1559523359", "gb"],
    ["https://geo.music.apple.com/de/album/never-gonna-give-you-up/1559523357?i=1559523359&app=music", "de"],
    ["https://itunes.apple.com/de/album/never-gonna-give-you-up/id1559523357?i=1559523359", "de"],
    ["https://music.apple.com/album/never-gonna-give-you-up/1559523357?i=1559523359", null],
  ])("reads the track from %s", (input, storefront) => {
    expect(parseLink(input)).toEqual({
      kind: "track",
      provider: "apple",
      id: "1559523359",
      storefront,
      canonical: "https://music.apple.com/song/1559523359",
    });
  });

  it("rejects an album link without ?i=", () => {
    expect(errorOf("https://music.apple.com/de/album/3-originals/1559523357").code).toBe("unsupported_type");
  });

  it("reads the song out of the link apple.co/sagharbor lands on, which starts its tracking with a second ?", () => {
    const landed = "https://geo.music.apple.com/us/album/sag-harbor/6781030197?i=6781030199?app=music&ls=1&itscg=80005&itsct=sng_tyler_sagharbor_062426";
    expect(parseLink(landed)).toMatchObject({ provider: "apple", id: "6781030199", storefront: "us" });
    expect(errorOf("https://music.apple.com/us/album/sag-harbor/6781030197?i=?app=music").code).toBe("unsupported_type");
  });

  it.each([
    ["https://apple.co/sagharbor", "https://apple.co/sagharbor"],
    ["apple.co/47OzHUx?x=1", "https://apple.co/47OzHUx"],
    ["https://www.apple.co/sagharbor", "https://apple.co/sagharbor"],
  ])("treats %s as a short link to follow", (input, short) => {
    expect(parseLink(input)).toEqual({ kind: "short", provider: "apple", url: short, canonical: short });
  });

  it("says apple.co itself is not a song", () => {
    expect(errorOf("https://apple.co/").code).toBe("unsupported_service");
  });

  it("rejects playlists and artists", () => {
    expect(errorOf("https://music.apple.com/de/playlist/x/pl.504a9420747e43ec93e4faa999a8bef9").code).toBe("unsupported_type");
    expect(errorOf("https://music.apple.com/de/artist/rick-astley/669771").code).toBe("unsupported_type");
  });
});

describe("parseLink: Deezer", () => {
  it.each([
    "https://www.deezer.com/track/14408104",
    "https://www.deezer.com/de/track/14408104",
    "https://deezer.com/us/track/14408104?utm_source=deezer",
    "https://www.deezer.com/track/14408104/",
  ])("reads the track from %s", (input) => {
    expect(parseLink(input)).toEqual({
      kind: "track",
      provider: "deezer",
      id: "14408104",
      storefront: null,
      canonical: "https://www.deezer.com/track/14408104",
    });
  });

  it.each(["https://deezer.page.link/AbCdEfGh12345678", "https://link.deezer.com/s/30AbCdEfGh", "https://dzr.page.link/abc"])(
    "treats %s as a short link to follow",
    (input) => {
      const parsed = parseLink(input);
      expect(parsed).toMatchObject({ kind: "short", provider: "deezer", canonical: input });
    },
  );

  it("ignores punctuation around the link", () => {
    expect(parseLink("(https://www.deezer.com/track/14408104).")).toMatchObject({ provider: "deezer", id: "14408104" });
    expect(parseLink("https://music.apple.com/de/album/x/1559523357?i=1559523359.")).toMatchObject({ provider: "apple", id: "1559523359" });
  });

  it("rejects albums and playlists", () => {
    expect(errorOf("https://www.deezer.com/de/album/1234").code).toBe("unsupported_type");
    expect(errorOf("https://www.deezer.com/playlist/1234").code).toBe("unsupported_type");
  });
});

describe("parseLink: Audiomack", () => {
  it.each([
    "https://audiomack.com/burna-boy/song/last-last",
    "https://www.audiomack.com/burna-boy/song/last-last/",
    "https://audiomack.com/burna-boy/song/last-last?share=1",
    "audiomack.com/burna-boy/song/last-last",
    "https://audiomack.com/song/burna-boy/last-last",
    "https://audiomack.com/embed/song/burna-boy/last-last",
    "https://audiomack.com/Burna-Boy/song/Last-Last",
  ])("reads the song from %s", (input) => {
    expect(parseLink(input)).toEqual({
      kind: "track",
      provider: "audiomack",
      id: "burna-boy/last-last",
      storefront: null,
      canonical: "https://audiomack.com/burna-boy/song/last-last",
    });
  });

  it.each([
    "https://audiomack.com/burna-boy/album/love-damini",
    "https://audiomack.com/album/burna-boy/love-damini",
    "https://audiomack.com/embed/album/burna-boy/love-damini",
    "https://audiomack.com/burna-boy/playlist/hits",
    "https://audiomack.com/embed/playlist/burna-boy/hits",
    "https://audiomack.com/burna-boy",
  ])("refuses %s as not a single song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "unsupported_type", status: 422 });
  });

  it.each(["https://audiomack.com/", "https://audiomack.com/burna-boy/song", "https://audiomack.com/burna-boy/song/a%22b"])(
    "says %s is not a song",
    (input) => {
      expect(errorOf(input)).toMatchObject({ code: "not_a_link", message: "That Audiomack link doesn't point to a song." });
    },
  );
});

describe("parseLink: TIDAL", () => {
  it.each([
    "https://tidal.com/track/1781883",
    "https://tidal.com/track/1781883/u",
    "https://tidal.com/browse/track/1781883",
    "https://tidal.com/browse/track/1781883/u",
    "https://www.tidal.com/browse/track/1781883?u",
    "https://listen.tidal.com/track/1781883",
    "https://listen.tidal.com/album/1781864/track/1781883",
    "tidal.com/browse/track/1781883",
    "Check this out: https://tidal.com/browse/track/1781883/u.",
  ])("reads the song from %s", (input) => {
    expect(parseLink(input)).toEqual({ kind: "track", provider: "tidal", id: "1781883", storefront: null, canonical: "https://tidal.com/track/1781883" });
  });

  it.each([
    "https://tidal.com/browse/album/1781864",
    "https://listen.tidal.com/album/1781864",
    "https://tidal.com/browse/playlist/5b1b7a4f-0d4b-4f0a-9c2b-6f5e5d4c3b2a",
    "https://tidal.com/browse/artist/1234",
    "https://listen.tidal.com/mix/0123456789abcdef",
    "https://tidal.com/browse/video/1234",
  ])("refuses %s as not a single song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "unsupported_type", status: 422 });
  });

  it.each(["https://tidal.com/", "https://tidal.com/browse/track/abc", "https://listen.tidal.com/track/", "https://tidal.com/search?q=never", "https://offer.tidal.com/track/1781883"])(
    "says %s doesn't point to a song",
    (input) => {
      expect(errorOf(input)).toMatchObject({ code: "not_a_link", message: "That Tidal link doesn't point to a song." });
    },
  );
});

describe("parseLink: QQ Music", () => {
  const MID = "000th8ka2NdnID";

  it.each([
    `https://y.qq.com/n/ryqq_v2/songDetail/${MID}`,
    `https://y.qq.com/n/ryqq/songDetail/${MID}`,
    `https://y.qq.com/n/ryqq_v2/songDetail/${MID}?songtype=0`,
    `https://i.y.qq.com/v8/playsong.html?songmid=${MID}`,
    `https://i.y.qq.com/v8/playsong.html?ADTAG=ryqq.songDetail&songmid=${MID}&songtype=0`,
    `y.qq.com/n/ryqq_v2/songDetail/${MID}`,
    `Blinding Lights https://y.qq.com/n/ryqq_v2/songDetail/${MID}.`,
  ])("reads the song from %s", (input) => {
    expect(parseLink(input)).toEqual({
      kind: "track",
      provider: "qqmusic",
      id: MID,
      storefront: null,
      canonical: `https://y.qq.com/n/ryqq_v2/songDetail/${MID}`,
    });
  });

  it.each(["https://y.qq.com/n/ryqq_v2/albumDetail/0036Ue1l4K8s3c", "https://y.qq.com/n/ryqq_v2/singer/004YnseG2vQN7h", "https://y.qq.com/n/ryqq_v2/playlist/7256912512"])(
    "rejects %s as not a single song",
    (input) => {
      expect(errorOf(input).code).toBe("unsupported_type");
    },
  );

  it.each([
    "https://y.qq.com/",
    "https://y.qq.com/n/ryqq_v2/songDetail/short",
    "https://i.y.qq.com/v8/playsong.html",
    "https://i.y.qq.com/v8/playsong.html?songmid=not-a-mid",
    "https://i.y.qq.com/n2/m/index.html",
  ])("says %s doesn't point to a song", (input) => {
    const error = errorOf(input);
    expect(error.code).toBe("not_a_link");
    expect(error.message).toBe("That QQ Music link doesn't point to a song.");
  });
});

describe("parseLink: Bandcamp", () => {
  const BE_SWEET = "https://michellezauner.bandcamp.com/track/be-sweet";

  it.each([
    BE_SWEET,
    `${BE_SWEET}?from=embed`,
    `${BE_SWEET}#lyrics`,
    `${BE_SWEET}/`,
    "http://MichelleZauner.Bandcamp.com/track/be-sweet",
    "https://michellezauner.bandcamp.com/track/Be-Sweet",
    "michellezauner.bandcamp.com/track/be-sweet",
    `New one! ${BE_SWEET}.`,
  ])("reads the track from %s", (input) => {
    expect(parseLink(input)).toEqual({ kind: "track", provider: "bandcamp", id: "michellezauner/be-sweet", storefront: null, canonical: BE_SWEET });
  });

  it.each(["https://michellezauner.bandcamp.com/album/jubilee", "https://michellezauner.bandcamp.com/album/jubilee?label=1"])(
    "refuses the album %s as unsupported",
    (input) => {
      expect(errorOf(input)).toMatchObject({ code: "unsupported_type", status: 422, message: expect.stringMatching(/single songs/) });
    },
  );

  it.each([
    "https://michellezauner.bandcamp.com/",
    "https://michellezauner.bandcamp.com/music",
    "https://michellezauner.bandcamp.com/track/",
    "https://michellezauner.bandcamp.com/track/be-sweet/extra",
    "https://bandcamp.com/discover",
    "https://daily.bandcamp.com/features/some-story",
  ])("says %s is not a song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "not_a_link", message: "That Bandcamp link doesn't point to a song." });
  });

  it.each(["https://bandcamp.com.evil.example/track/be-sweet", "https://notbandcamp.com/track/be-sweet"])("doesn't take %s for Bandcamp", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "unsupported_service", message: expect.stringMatching(/doesn't know that site/) });
  });

  // An artist's own domain serves the same pages, but nothing in the host says it is Bandcamp's.
  it("refuses a track on an artist's own domain as an unknown site", () => {
    expect(errorOf("https://music.someartist.example/track/be-sweet")).toMatchObject({ code: "unsupported_service", status: 422 });
  });
});

describe("parseLink: ISRC", () => {
  it.each(["GBARL0600786", "gbarl0600786", "  GBARL0600786\n", "GB-ARL-06-00786", "GB ARL 06 00786", "ISRC: GBARL0600786", "isrc GB-ARL-06-00786"])(
    "reads %j as an ISRC",
    (input) => {
      expect(parseLink(input)).toEqual({ kind: "isrc", isrc: "GBARL0600786" });
    },
  );

  it.each(["GBARL060078", "GBARL06007860", "GBARL06OO786", "12ARL0600786"])("does not read %j as an ISRC", (input) => {
    expect(parseLink(input)).toMatchObject({ kind: "words" });
  });
});

describe("parseLink: boppin", () => {
  it.each([
    "https://boppin.de/s/Ab3dE9xZ",
    "boppin.de/s/Ab3dE9xZ",
    "https://www.boppin.de/s/Ab3dE9xZ/?show=1",
    "https://boppin.de/?r=Ab3dE9xZ",
    "Listen to this: https://boppin.de/s/Ab3dE9xZ.",
  ])("reads %j as a share link", (input) => {
    expect(parseLink(input)).toEqual({ kind: "share", id: "Ab3dE9xZ" });
  });

  it("reads links to the host it is served from", () => {
    expect(parseLink("http://localhost:8787/s/Ab3dE9xZ", "localhost")).toEqual({ kind: "share", id: "Ab3dE9xZ" });
    expect(errorOf("http://localhost:8787/s/Ab3dE9xZ").code).toBe("unsupported_service");
  });

  it.each(["https://boppin.de/", "https://boppin.de/s/short", "https://boppin.de/change?id=Ab3dE9xZ"])("says %j is not a song", (input) => {
    const error = errorOf(input);
    expect(error.code).toBe("not_a_link");
    expect(error.message).toMatch(/boppin link doesn't point to a song/);
  });
});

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
    expect(parseLink(input)).toEqual({ kind: "track", provider: "youtube", id: "-aIiQj79b6Q", storefront: null, canonical: "https://music.youtube.com/watch?v=-aIiQj79b6Q" });
  });

  it.each([
    "https://music.youtube.com/playlist?list=OLAK5uy_kXyz0123456789abcdefghijklmnopq",
    "https://www.youtube.com/playlist?list=PL0123456789",
    "https://music.youtube.com/browse/MPREb_0123456789a",
    "https://music.youtube.com/channel/UCwZEU0wAwIyZb4x5G_KJp2w",
    "https://www.youtube.com/@RickAstleyYT",
  ])("refuses %s as not a single song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "unsupported_type", status: 422 });
  });

  it.each([
    "https://music.youtube.com/",
    "https://music.youtube.com/watch",
    "https://music.youtube.com/watch?v=short",
    "https://www.youtube.com/watch?v=-aIiQj79b6Q0",
    "https://youtu.be/",
    "https://music.youtube.com/search?q=never+gonna",
  ])("says %s doesn't point to a song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "not_a_link", message: "That YouTube Music link doesn't point to a song." });
  });
});

describe("parseLink: everything else", () => {
  it.each([
    ["https://music.amazon.de/albums/B0123?trackAsin=B0456", /Amazon Music/],
    ["https://soundcloud.com/artist/track", /SoundCloud/],
    ["https://open.qobuz.com/track/200804904", /Qobuz links can't be converted yet/],
    ["https://play.qobuz.com/track/200804904", /Qobuz/],
    ["https://www.qobuz.com/de-de/album/flowers-miley-cyrus/ezc4lvzlbfdkb", /Qobuz/],
    ["https://example.com/some/page", /doesn't know that site/],
  ])("names the unsupported service in %s", (input, message) => {
    const error = errorOf(input);
    expect(error.code).toBe("unsupported_service");
    expect(error.message).toMatch(message);
    expect(error.status).toBe(422);
  });

  it.each([
    ["", "empty"],
    ["   ", "empty"],
    ["https://open.spotify.com/track/short", "not_a_link"],
    ["https://open.spotify.com/", "not_a_link"],
    ["x".repeat(3000), "not_a_link"],
  ] as const)("rejects %j as %s", (input, code) => {
    expect(errorOf(input).code).toBe(code);
  });
});

describe("parseLink: words for a song search", () => {
  it.each([
    "will.i.am",
    "Panic! at the Disco.com",
    "Bohemian Rhapsody Queen",
    "never gonna give you up",
    "example.com/song",
    "spotify.com",
    "javascript:alert(1)",
    "ftp://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  ])("reads %j as words", (input) => {
    expect(parseLink(input)).toEqual({ kind: "words", text: input });
  });

  it("reads the words without the space around them", () => {
    expect(parseLink("  Bohemian Rhapsody Queen\n")).toEqual({ kind: "words", text: "Bohemian Rhapsody Queen" });
  });

  it.each([
    ["deezer.com/track/3135556", { kind: "track", provider: "deezer", id: "3135556" }],
    ["spotify.link/abc", { kind: "short", provider: "spotify" }],
    ["youtube.com/watch?v=-aIiQj79b6Q", { kind: "track", provider: "youtube" }],
    ["boppin.de/s/Ab3dE9xZ", { kind: "share", id: "Ab3dE9xZ" }],
  ])("still reads the bare domain %j as a link", (input, link) => {
    expect(parseLink(input)).toMatchObject(link);
  });

  it.each([
    ["youtube.com/watch?v=x", "not_a_link"],
    ["soundcloud.com/artist/track", "unsupported_service"],
    ["music.amazon.de/albums/B0123", "unsupported_service"],
    ["open.qobuz.com/track/1", "unsupported_service"],
    ["spotify.link", "unsupported_service"],
    ["open.spotify.com/album/6N9PS4QXF1D0OWPk0Sxtb4", "unsupported_type"],
  ])("refuses the bare domain %j of a known host as its https link is refused (%s)", (input, code) => {
    expect(errorOf(input).code).toBe(code);
    expect(errorOf(input).message).toBe(errorOf(`https://${input}`).message);
  });

  it("refuses a spotify: text that is no URI as not a link, not as words", () => {
    expect(errorOf("spotify:foo")).toMatchObject({ code: "not_a_link", message: expect.stringMatching(/doesn't look like a link/) });
  });

  it("reads a bare domain of the host boppin is served from as a link", () => {
    expect(parseLink("bop.example.org/s/Ab3dE9xZ", "bop.example.org")).toEqual({ kind: "share", id: "Ab3dE9xZ" });
    expect(parseLink("bop.example.org/s/Ab3dE9xZ")).toEqual({ kind: "words", text: "bop.example.org/s/Ab3dE9xZ" });
  });

  it("still says it doesn't know the site behind an http(s) link", () => {
    expect(errorOf("https://example.com/song")).toMatchObject({ code: "unsupported_service", message: expect.stringMatching(/doesn't know that site/) });
  });

  it("still refuses text over 2048 characters as too long", () => {
    expect(errorOf("x".repeat(3000))).toMatchObject({ code: "not_a_link", message: expect.stringMatching(/too long/) });
  });
});

describe("findTrackUrl", () => {
  it("finds a track URL inside a short link's landing page", () => {
    expect(findTrackUrl(`<a href="https://open.spotify.com/track/${SPOTIFY_ID}?si=1">open</a>`, "spotify")).toBe(
      `https://open.spotify.com/track/${SPOTIFY_ID}`,
    );
    expect(findTrackUrl('window.location = "https://www.deezer.com/de/track/14408104?x=1"', "deezer")).toBe("https://www.deezer.com/de/track/14408104");
    expect(findTrackUrl('window.location = "https://www.deezer.com/de/track/14408104?x=1"', "spotify")).toBeNull();
    expect(findTrackUrl("<html>nothing</html>", "spotify")).toBeNull();
  });
});
