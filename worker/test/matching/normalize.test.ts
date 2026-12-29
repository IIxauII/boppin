import { describe, expect, it } from "vitest";
import {
  normalizeArtist,
  normalizeTitle,
  splitArtists,
  titleForSearch,
  titlesMatch,
} from "../../src/matching/normalize";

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

  it("treats punctuation and ampersands alike", () => {
    expect(normalizeTitle("Rock & Roll")).toBe(normalizeTitle("Rock and Roll"));
    expect(normalizeTitle("Don't Stop Me Now")).toBe(normalizeTitle("Don’t Stop Me Now"));
  });
});

describe("normalizeTitle and normalizeArtist: non-Latin scripts", () => {
  it("preserves Japanese voiced kana and non-Latin combining vowel marks", () => {
    expect(normalizeTitle("ありがとう")).toBe("ありがとう");
    expect(normalizeTitle("が")).toBe("が");
    expect(normalizeTitle("が")).not.toBe(normalizeTitle("か"));
    expect(normalizeTitle("ば")).not.toBe(normalizeTitle("は"));
    expect(normalizeTitle("ぱ")).not.toBe(normalizeTitle("は"));
    expect(normalizeTitle("ぱ")).not.toBe(normalizeTitle("ば"));
    expect(normalizeArtist("が")).toBe("が");
    expect(normalizeTitle("दिल")).toBe("दिल");
    expect(normalizeTitle("दूल")).toBe("दूल");
    expect(normalizeTitle("दिल")).not.toBe(normalizeTitle("दूल"));
    expect(normalizeArtist("दिल")).not.toBe(normalizeArtist("दूल"));
  });
});

describe("normalizeTitle's featuring credits and notes", () => {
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

describe("splitArtists", () => {
  it("does not split artist names that start with feat, ft or vs", () => {
    expect(splitArtists("Feathers")).toEqual(["feathers"]);
    expect(splitArtists("FTIsland")).toEqual(["ftisland"]);
    expect(splitArtists("VSO")).toEqual(["vso"]);
  });

  it("splits collaborations separated by feat, ft and vs", () => {
    expect(splitArtists("A feat. B")).toEqual(["a", "b"]);
    expect(splitArtists("A feat B")).toEqual(["a", "b"]);
    expect(splitArtists("A ft. B")).toEqual(["a", "b"]);
    expect(splitArtists("A ft B")).toEqual(["a", "b"]);
    expect(splitArtists("A vs. B")).toEqual(["a", "b"]);
    expect(splitArtists("A vs B")).toEqual(["a", "b"]);
  });
});
