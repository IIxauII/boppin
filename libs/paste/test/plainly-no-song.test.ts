import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { CATALOG } from "@boppin/catalog";
import { describe, expect, it } from "vitest";
import { PLAINLY_NO_SONG, plainlyNoSongScript, REPO } from "../scripts/plainly-no-song.ts";

const written = readFileSync(new URL(PLAINLY_NO_SONG, REPO), "utf8");
const plainlyNoSong = (address: string): unknown =>
  runInNewContext(`${written}\nboppinPaste.plainlyNoSong(address);`, { URL, address });

it("the Safari extension has the paste library's reading as it is now (mise run //libs/catalog:marks writes it)", () => {
  expect(written).toBe(plainlyNoSongScript());
});

describe("an address that is plainly no song's", () => {
  it.each([
    "https://open.spotify.com/album/4LH4d3cOWNNsVw41Gqt2kv",
    "https://open.spotify.com/intl-de/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc",
    "https://open.spotify.com/artist/0gxyHStUsqpMadRV0Di1Qt",
    "https://music.apple.com/de/album/3-originals/1559523357",
    "https://music.apple.com/de/playlist/x/pl.504a9420747e43ec93e4faa999a8bef9",
    "https://geo.music.apple.com/de/artist/rick-astley/669771",
    "https://www.deezer.com/de/album/302127",
    "https://deezer.com/playlist/908622995",
    "https://tidal.com/browse/artist/7804",
    "https://audiomack.com/burna-boy",
    "https://audiomack.com/burna-boy/album/love-damini",
    "https://y.qq.com/n/ryqq_v2/singer/0025NhlN2yWrP4",
    "https://japanesebreakfast.bandcamp.com/album/jubilee",
    "https://music.youtube.com/playlist?list=PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i",
    "https://music.youtube.com/channel/UCuAXFkgsw1L7xaCfnd5JJOw",
  ])("is told by the address: %s", (address) => {
    expect(plainlyNoSong(address)).toBe(true);
  });

  it.each(CATALOG.flatMap(({ linkHosts = [] }) => linkHosts.map((host) => `https://${host.replace("*", "artist")}/`)))(
    "is a music app's front page: %s",
    (address) => {
      expect(plainlyNoSong(address)).toBe(true);
    },
  );

  it.each([
    "https://www.deezer.com/de/",
    "https://open.spotify.com/intl-de",
    "https://music.apple.com/de/search?term=rick%20astley",
    "https://open.spotify.com/search/rick%20astley",
    "https://music.youtube.com/search?q=rick+astley",
  ])("is a front page in one language, or a search: %s", (address) => {
    expect(plainlyNoSong(address)).toBe(true);
  });

  it.each([
    "https://music.amazon.com/tracks/B0DNTPFPVJ",
    "https://soundcloud.com/rick-astley-official/never-gonna-give-you-up",
    "https://open.qobuz.com/track/59954869",
  ])("is one of a music app boppin only links to: %s", (address) => {
    expect(plainlyNoSong(address)).toBe(true);
  });
});

describe("an address that is a song's, or may be", () => {
  it.each([
    "https://open.spotify.com/intl-de/track/4cOdK2wGLETKBW3PvgPWqT?si=abc",
    "https://music.apple.com/de/album/never-gonna-give-you-up/1558533900?i=1558534271",
    "https://music.apple.com/de/song/1559523359",
    "https://www.deezer.com/track/3135556",
    "https://tidal.com/album/77646168/track/77646169",
    "https://audiomack.com/burna-boy/song/last-last",
    "https://i.y.qq.com/v8/playsong.html?songmid=0039MnYb0qxYhV",
    "https://japanesebreakfast.bandcamp.com/track/be-sweet",
    "https://japanesebreakfast.bandcamp.com/track/search",
    "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.deezer.com/something/new",
    "not a url",
    "",
  ])("is told apart from those: %s", (address) => {
    expect(plainlyNoSong(address)).toBe(false);
  });
});
