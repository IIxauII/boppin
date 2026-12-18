import { describe, expect, it } from "vitest";
import {
  artistsMatch,
  canMatchFuzzily,
  durationsMatch,
  isFuzzyMatch,
  normalizeTitle,
  pickBestMatch,
  titleForSearch,
  titlesMatch,
} from "../src/lib/normalize";
import type { Candidate, TrackMeta } from "../src/types";

function track(title: string, artist: string, seconds: number | null): TrackMeta {
  return {
    title,
    artist,
    album: null,
    durationMs: seconds === null ? null : seconds * 1000,
    artworkUrl: null,
    isrc: null,
  };
}

function candidate(id: string, title: string, artist: string, seconds: number, readable?: boolean): Candidate {
  return { ...track(title, artist, seconds), trackId: id, url: `https://example.test/${id}`, readable };
}

describe("normalizeTitle", () => {
  it.each([
    ["Never Gonna Give You Up", "never gonna give you up"],
    ["Never Gonna Give You Up (2022 Remaster)", "never gonna give you up"],
    ["Never Gonna Give You Up - 2022 Remaster", "never gonna give you up"],
    ["Heroes - 2017 Remaster", "heroes"],
    ["Here Comes The Sun - Remastered 2009", "here comes the sun"],
    ["Here Comes the Sun (Remastered 2009)", "here comes the sun"],
    ["Paranoid Android [Remastered]", "paranoid android"],
    ["Bohemian Rhapsody (Digitally Remastered 2011)", "bohemian rhapsody"],
    ["Rocket Man (Mono Version)", "rocket man"],
  ])("strips the remaster note from %j", (input, expected) => {
    expect(normalizeTitle(input)).toBe(expected);
  });

  it.each([
    ["Blue (Da Ba Dee) - Radio Edit", "blue da ba dee"],
    ["Titanium (Radio Edit)", "titanium"],
    ["Sandstorm - Radio Edit", "sandstorm"],
    ["One More Time (Radio Edit) [Remastered]", "one more time"],
    ["Clocks - Single Version", "clocks"],
    ["Song 2 (Album Version)", "song 2"],
  ])("strips the radio/single edit note from %j", (input, expected) => {
    expect(normalizeTitle(input)).toBe(expected);
  });

  it.each([
    ["Déjà Vu", "deja vu"],
    ["Señorita", "senorita"],
    ["Für Elise", "fur elise"],
    ["Straße", "strasse"],
    ["Smørrebrød", "smorrebrod"],
    ["Hoppípolla", "hoppipolla"],
    ["Ｆｕｌｌｗｉｄｔｈ", "fullwidth"],
  ])("folds accents in %j", (input, expected) => {
    expect(normalizeTitle(input)).toBe(expected);
  });

  it("drops featuring credits, which music apps put in different places", () => {
    expect(normalizeTitle("Titanium (feat. Sia)")).toBe("titanium");
    expect(normalizeTitle("Stay (with Justin Bieber)")).toBe("stay");
  });

  it("drops a featuring credit whatever punctuation the names contain", () => {
    expect(normalizeTitle("Song (feat. AC/DC)")).toBe("song");
    expect(normalizeTitle("Song (feat. A / B; C)")).toBe("song");
    expect(normalizeTitle("Song (Radio Edit / feat. A - B)")).toBe("song");
    expect(normalizeTitle("Song (Live / feat. A)")).toBe("song live feat a");
  });

  it("keeps notes that name a different recording", () => {
    expect(normalizeTitle("Never Gonna Give You Up (Cake Mix)")).toBe("never gonna give you up cake mix");
    expect(normalizeTitle("Hotel California (Live)")).toBe("hotel california live");
    expect(normalizeTitle("Layla - Acoustic")).toBe("layla acoustic");
    expect(normalizeTitle("Blue (Da Ba Dee)")).toBe("blue da ba dee");
  });

  it("keeps a segment that mixes a version note with something that names another recording", () => {
    expect(normalizeTitle("Song (Live - 2011 Remaster)")).toBe("song live");
    expect(titlesMatch("Song (Live - 2011 Remaster)", "Song (Live)")).toBe(true);
    expect(normalizeTitle("Song (Acoustic, Bonus Track)")).toBe("song acoustic bonus track");
    expect(normalizeTitle("Rather Be (Clean Bandit Remix)")).toBe("rather be clean bandit remix");
    expect(normalizeTitle("Song - Live / Remastered")).toBe("song live remastered");
    expect(titlesMatch("Song (Live - 2011 Remaster)", "Song")).toBe(false);
  });

  it("drops a segment made only of version notes and featuring credits", () => {
    expect(normalizeTitle("Get Lucky (Radio Edit - feat. Pharrell Williams and Nile Rodgers)")).toBe("get lucky");
    expect(normalizeTitle("Song (Remastered 2011 / Mono)")).toBe("song");
    expect(normalizeTitle("Song (Deluxe Edition) [2019 Remaster]")).toBe("song");
  });

  it("treats punctuation and ampersands alike", () => {
    expect(normalizeTitle("Rock & Roll")).toBe(normalizeTitle("Rock and Roll"));
    expect(normalizeTitle("Don't Stop Me Now")).toBe(normalizeTitle("Don’t Stop Me Now"));
  });
});

describe("titleForSearch", () => {
  it("drops version notes but keeps the spelling", () => {
    expect(titleForSearch("Get Lucky (Radio Edit - feat. Pharrell Williams and Nile Rodgers)")).toBe("Get Lucky");
    expect(titleForSearch("Déjà Vu - 2011 Remaster")).toBe("Déjà Vu");
    expect(titleForSearch("Hotel California (Live)")).toBe("Hotel California (Live)");
    expect(titleForSearch("(Remastered)")).toBe("(Remastered)");
    // A long s is no s here, though a pattern's `i` beside its `u` would read it as one.
    expect(titleForSearch("Reise (Remaſter)")).toBe("Reise (Remaſter)");
  });
});

describe("durationsMatch (±3 s)", () => {
  it.each([
    [214_000, 211_000, true],
    [211_000, 214_000, true],
    [213_573, 211_000, true],
    [214_000, 210_999, false],
    [214_000, 217_001, false],
    [214_000, 214_000, true],
  ])("%d vs %d → %s", (a, b, expected) => {
    expect(durationsMatch(a, b)).toBe(expected);
  });

  it("never matches when a length is unknown", () => {
    expect(durationsMatch(null, 214_000)).toBe(false);
    expect(durationsMatch(214_000, null)).toBe(false);
  });
});

describe("artistsMatch", () => {
  it.each([
    ["Rick Astley", "Rick Astley", true],
    ["Beyoncé", "Beyonce", true],
    ["Sigur Rós", "SIGUR ROS", true],
    ["David Guetta, Sia", "David Guetta", true],
    ["David Guetta", "David Guetta & Sia", true],
    ["Simon & Garfunkel", "Simon & Garfunkel", true],
    ["AC/DC", "AC/DC", true],
    ["Rick Astley", "Rick James", false],
    ["Sia", "David Guetta feat. Sia", true],
    ["Sia", "David Guetta", false],
    ["", "Rick Astley", false],
  ])("%j vs %j → %s", (a, b, expected) => {
    expect(artistsMatch(a, b)).toBe(expected);
  });
});

describe("isFuzzyMatch", () => {
  const source = track("Never Gonna Give You Up", "Rick Astley", 214);

  it("accepts a remaster of the same length", () => {
    expect(isFuzzyMatch(source, track("Never Gonna Give You Up (2022 Remaster)", "Rick Astley", 213.56))).toBe(true);
  });

  it("rejects the same title when the length is more than 3 s off", () => {
    expect(isFuzzyMatch(source, track("Never Gonna Give You Up", "Rick Astley", 209))).toBe(false);
  });

  it("rejects a different mix and a different artist", () => {
    expect(isFuzzyMatch(source, track("Never Gonna Give You Up (Cake Mix)", "Rick Astley", 214))).toBe(false);
    expect(isFuzzyMatch(source, track("Never Gonna Give You Up", "Barry White", 214))).toBe(false);
  });

  it("matches a radio edit against the plain title when the lengths agree", () => {
    expect(
      isFuzzyMatch(
        track("Blue (Da Ba Dee) - Radio Edit", "Eiffel 65", 219),
        track("Blue (Da Ba Dee)", "Eiffel 65", 220),
      ),
    ).toBe(true);
    expect(
      isFuzzyMatch(
        track("Blue (Da Ba Dee) - Radio Edit", "Eiffel 65", 219),
        track("Blue (Da Ba Dee)", "Eiffel 65", 283),
      ),
    ).toBe(false);
  });
});

describe("isFuzzyMatch, when a music app gives no length", () => {
  const album = "Whenever You Need Somebody";
  const lengthless: TrackMeta = { ...track("Never Gonna Give You Up", "Rick Astley", null), album, noLength: true };
  const onAlbum = (name: string | null, seconds: number | null = 214): TrackMeta => ({
    ...track("Never Gonna Give You Up", "Rick Astley", seconds),
    album: name,
  });

  it("matches on title, artist and album, whichever side has no length", () => {
    expect(isFuzzyMatch(lengthless, onAlbum(album))).toBe(true);
    expect(isFuzzyMatch(onAlbum(album), lengthless)).toBe(true);
  });

  it("matches two songs whose music apps both give no length on the album alone", () => {
    expect(isFuzzyMatch(lengthless, { ...lengthless })).toBe(true);
    expect(isFuzzyMatch(lengthless, { ...lengthless, album: "80s Hits" })).toBe(false);
  });

  it("matches an album that differs only by a version note", () => {
    expect(isFuzzyMatch(lengthless, onAlbum("Whenever You Need Somebody (Deluxe Edition)"))).toBe(true);
  });

  it("rejects another album, and an album missing on either side", () => {
    expect(isFuzzyMatch(lengthless, onAlbum("80s Hits"))).toBe(false);
    expect(isFuzzyMatch(lengthless, onAlbum(null))).toBe(false);
    expect(isFuzzyMatch({ ...lengthless, album: null }, onAlbum(album))).toBe(false);
    expect(isFuzzyMatch({ ...lengthless, album: null }, onAlbum(null))).toBe(false);
  });

  it("still compares title and artist", () => {
    expect(isFuzzyMatch(lengthless, { ...onAlbum(album), title: "Never Gonna Give You Up (Cake Mix)" })).toBe(false);
    expect(isFuzzyMatch(lengthless, { ...onAlbum(album), artist: "Barry White" })).toBe(false);
  });

  it("rejects a missing length from a music app that normally gives one, same album or not", () => {
    expect(isFuzzyMatch(onAlbum(album, null), onAlbum(album))).toBe(false);
    expect(isFuzzyMatch(onAlbum(album), onAlbum(album, null))).toBe(false);
    expect(isFuzzyMatch(lengthless, onAlbum(album, null))).toBe(false);
  });

  it("keeps the length rule when the music app's song has a length after all", () => {
    const filled: TrackMeta = { ...lengthless, durationMs: 214_000 };
    expect(isFuzzyMatch(filled, onAlbum(album, 209))).toBe(false);
    expect(isFuzzyMatch(filled, onAlbum("80s Hits", 213))).toBe(true);
  });
});

describe("canMatchFuzzily", () => {
  const withLength = track("Never Gonna Give You Up", "Rick Astley", 214);
  const noLength = track("Never Gonna Give You Up", "Rick Astley", null);

  it("needs an artist and a length", () => {
    expect(canMatchFuzzily(withLength)).toBe(true);
    expect(canMatchFuzzily({ ...withLength, artist: "" })).toBe(false);
    expect(canMatchFuzzily(noLength)).toBe(false);
    expect(canMatchFuzzily({ ...noLength, album: "Whenever You Need Somebody" })).toBe(false);
  });

  it("takes an album in the length's place from a music app that gives no length", () => {
    expect(canMatchFuzzily({ ...noLength, album: "Whenever You Need Somebody", noLength: true })).toBe(true);
    expect(canMatchFuzzily({ ...noLength, noLength: true })).toBe(false);
    expect(canMatchFuzzily({ ...noLength, artist: "", album: "Whenever You Need Somebody", noLength: true })).toBe(
      false,
    );
  });
});

describe("pickBestMatch", () => {
  const source = track("Never Gonna Give You Up", "Rick Astley", 214);

  it("returns null when nothing passes the fuzzy rule", () => {
    expect(
      pickBestMatch(source, [candidate("1", "Never Gonna Give You Up (Cake Mix)", "Rick Astley", 347)]),
    ).toBeNull();
    expect(pickBestMatch(source, [])).toBeNull();
  });

  it("prefers the literal title over a remaster, then the closest length", () => {
    const best = pickBestMatch(source, [
      candidate("remaster", "Never Gonna Give You Up (2022 Remaster)", "Rick Astley", 214),
      candidate("far", "Never Gonna Give You Up", "Rick Astley", 211),
      candidate("near", "Never Gonna Give You Up", "Rick Astley", 213),
    ]);
    expect(best?.trackId).toBe("near");
  });

  it("prefers the release from the same album over a closer length on a compilation", () => {
    const fromAlbum = { ...source, album: "Whenever You Need Somebody" };
    const best = pickBestMatch(fromAlbum, [
      { ...candidate("compilation", "Never Gonna Give You Up", "Rick Astley", 214), album: "80s Hits" },
      {
        ...candidate("album", "Never Gonna Give You Up", "Rick Astley", 212),
        album: "Whenever You Need Somebody (Deluxe Edition)",
      },
    ]);
    expect(best?.trackId).toBe("album");
  });

  it("picks the candidate on the same album for a song whose music app gives no length, in the music app's order on a tie", () => {
    const lengthless: TrackMeta = {
      ...track("Never Gonna Give You Up", "Rick Astley", null),
      album: "Whenever You Need Somebody",
      noLength: true,
    };
    const best = pickBestMatch(lengthless, [
      { ...candidate("compilation", "Never Gonna Give You Up", "Rick Astley", 214), album: "80s Hits" },
      { ...candidate("first", "Never Gonna Give You Up", "Rick Astley", 214), album: "Whenever You Need Somebody" },
      { ...candidate("shorter", "Never Gonna Give You Up", "Rick Astley", 180), album: "Whenever You Need Somebody" },
    ]);
    expect(best?.trackId).toBe("first");
  });

  it("prefers a playable track over an unplayable one", () => {
    const best = pickBestMatch(source, [
      candidate("blocked", "Never Gonna Give You Up", "Rick Astley", 214, false),
      candidate("playable", "Never Gonna Give You Up", "Rick Astley", 212, true),
    ]);
    expect(best?.trackId).toBe("playable");
  });
});
