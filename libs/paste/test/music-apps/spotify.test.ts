import { describe, expect, it } from "vitest";
import { parseLink } from "../../src";
import { errorOf, SPOTIFY_ID } from "../pastes.ts";

describe("parseLink: Spotify", () => {
  it.each([
    `https://open.spotify.com/track/${SPOTIFY_ID}`,
    `https://open.spotify.com/track/${SPOTIFY_ID}?si=abc123def456`,
    `https://open.spotify.com/intl-de/track/${SPOTIFY_ID}?si=abc`,
    `https://open.spotify.com/intl-DE/track/${SPOTIFY_ID}`,
    `https://open.spotify.com/embed/track/${SPOTIFY_ID}`,
    `https://open.spotify.com/intl-de/embed/track/${SPOTIFY_ID}`,
    `https://open.spotify.com/embed/intl-de/track/${SPOTIFY_ID}`,
    `http://open.spotify.com/track/${SPOTIFY_ID}/`,
    `open.spotify.com/track/${SPOTIFY_ID}`,
    `open.spotify.com/track/${SPOTIFY_ID}.`,
    `spotify:track:${SPOTIFY_ID}`,
    `SPOTIFY:track:${SPOTIFY_ID}`,
    `Spotify:Track:${SPOTIFY_ID}`,
    `  https://open.spotify.com/track/${SPOTIFY_ID}\n`,
    `Check out this song! https://open.spotify.com/track/${SPOTIFY_ID}?si=x`,
  ])("reads the track from %s", (input) => {
    expect(parseLink(input)).toEqual({
      kind: "track",
      musicApp: "spotify",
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
    expect(parseLink(input)).toMatchObject({ musicApp: "spotify", id: SPOTIFY_ID });
  });
});

describe("parseLink: Spotify links to something else", () => {
  it.each([
    "https://spotify.link/AbCdEf123",
    "https://spotify.link/AbCdEf123?si=1",
    "https://spotify.app.link/AbCdEf123",
  ])("treats %s as a short link to follow", (input) => {
    expect(parseLink(input)).toEqual({
      kind: "short",
      musicApp: "spotify",
      url: input.split("?")[0],
      canonical: input.split("?")[0],
    });
  });

  it("rejects albums, playlists and artists with a clear message", () => {
    for (const type of ["album", "playlist", "artist"]) {
      const error = errorOf(`https://open.spotify.com/${type}/6N9PS4QXF1D0OWPk0Sxtb4`);
      expect(error).toMatchObject({ code: "notASong", values: {} });
    }
    expect(errorOf("spotify:album:6N9PS4QXF1D0OWPk0Sxtb4").code).toBe("notASong");
    expect(errorOf("SPOTIFY:album:6N9PS4QXF1D0OWPk0Sxtb4").code).toBe("notASong");
  });

  it.each([
    `https://open.spotify.com/track/${SPOTIFY_ID}/extra`,
    `https://open.spotify.com/track/embed/${SPOTIFY_ID}`,
    `https://open.spotify.com/embed/embed/track/${SPOTIFY_ID}`,
    `https://open.spotify.com/intl-de/intl-en/track/${SPOTIFY_ID}`,
    "spotify:track:short",
    "spotify:track:",
    `spotify:track:${SPOTIFY_ID}:extra`,
    "spotify:unknown:123",
  ])("says %s doesn't point to a song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "notASongLink", values: { musicApp: "Spotify" } });
  });
});
