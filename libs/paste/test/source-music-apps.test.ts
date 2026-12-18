import { describe, expect, it } from "vitest";
import { linkUrl, parseLink, readTrackLink, SOURCE_MUSIC_APP_IDS, type SourceMusicAppId } from "../src";

// Keyed by source music app, so a new entry doesn't compile until it has a link here.
const A_SONG_LINK: Record<SourceMusicAppId, string> = {
  spotify: "https://open.spotify.com/intl-de/track/4cOdK2wGLETKBW3PvgPWqT?si=abc",
  apple: "https://music.apple.com/de/album/never-gonna-give-you-up/1558533900?i=1558534271",
  deezer: "https://www.deezer.com/de/track/14408104",
  tidal: "https://listen.tidal.com/album/77646168/track/77646169",
  audiomack: "https://audiomack.com/song/Burna-Boy/Last-Last",
  qqmusic: "https://i.y.qq.com/v8/playsong.html?songmid=0039MnYb0qxYhV",
  bandcamp: "https://japanesebreakfast.bandcamp.com/track/Be-Sweet",
  youtube: "https://youtu.be/dQw4w9WgXcQ",
};

function pastedTrack(link: string) {
  const pasted = parseLink(link);
  if (pasted.kind !== "track") throw new Error(`${link} is read as ${pasted.kind}, not as a track`);
  return pasted;
}

describe("every source music app's link facts", () => {
  it.each(SOURCE_MUSIC_APP_IDS)("read %s's canonical link back as the same track", (id) => {
    const track = pastedTrack(A_SONG_LINK[id]);
    expect(track.musicApp).toBe(id);
    // The canonical link is the pasted-link key: a bop's own link, pasted again, has to find the bop.
    expect(track.canonical).not.toBe(A_SONG_LINK[id]);
    expect(parseLink(track.canonical)).toEqual({ ...track, storefront: null });
  });

  it.each(SOURCE_MUSIC_APP_IDS)("read %s's song in another service's answer as a paste of it is read", (id) => {
    expect(readTrackLink(linkUrl(new URL(A_SONG_LINK[id])))).toEqual(parseLink(A_SONG_LINK[id]));
  });
});
