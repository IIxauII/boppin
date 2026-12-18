import { describe, expect, it } from "vitest";
import { parseLink } from "../../src";
import { errorOf } from "../error-of.ts";

const SPOTIFY_ID = "4uLU6hMCjMI75M1A2tKUQC";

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
  });
});
