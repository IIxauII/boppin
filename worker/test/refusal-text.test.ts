import { describe, expect, it } from "vitest";
import { REFUSAL_CODES, Refusal, refused, type RefusalCode, type RefusalFacts } from "@boppin/paste";
import { refusalText } from "../src/refusal-text";

const SPOTIFY_ONLY = [{ id: "spotify" }] as const;
const SAMPLE_VALUES = { musicApp: "Tidal", isrc: "USXXX2600001", letters: "3" };

function sample(code: RefusalCode): Refusal {
  return new Refusal({ code, values: SAMPLE_VALUES } as RefusalFacts);
}

describe("every Refusal code", () => {
  it.each(REFUSAL_CODES)("%s has a text in English and in German, with its values filled in", (code) => {
    for (const language of ["en", "de"] as const) {
      const text = refusalText(sample(code), language, SPOTIFY_ONLY);
      expect(text.length).toBeGreaterThan(10);
      expect(text).not.toMatch(/[{}]|undefined/);
    }
  });

  // Today's sentences, apart from what to paste instead, split off from them.
  it.each<[RefusalCode, string]>([
    ["emptyPasteBox", "Nothing to convert yet. Paste a Spotify song link, or search for a song."],
    ["pasteTooLong", "That's too long to be a song link. Paste a Spotify song link."],
    ["notALink", "That doesn't look like a link. Paste a Spotify song link."],
    ["songSearchNeedsScript", "Song search needs JavaScript. Paste a Spotify song link."],
    ["unknownSite", "boppin doesn't know that site. Paste a Spotify song link."],
    ["notASourceMusicApp", "Tidal links can't be converted yet. Paste a Spotify song link."],
    ["boppinLinkNotABop", "That boppin link doesn't point to a song. Paste a Spotify song link."],
    ["noSuchBop", "That boppin link doesn't exist any more. Paste a Spotify song link."],
    ["notASong", "boppin converts single songs for now, not albums, playlists or artists."],
    ["notASongLink", "That Tidal link doesn't point to a song."],
    ["musicAppShortLinkNotASong", "That short link doesn't lead to a song. Paste a Spotify song link."],
    ["musicAppHasNoSong", "Tidal doesn't have a song at that link."],
    ["isrcNotFound", "boppin couldn't find a song with the ISRC USXXX2600001. Paste a Spotify song link."],
    ["songNotFound", "boppin couldn't find this song."],
    ["musicAppNotAnswering", "A music service isn't answering right now. Try again in a minute."],
    ["lookFailed", "A music service didn't answer. Try again in a minute."],
    ["songSearchShort", "Keep typing: a song search needs 3 letters."],
    ["songSearchLimit", "Hold your horses. Try again in a minute, or paste a link."],
    ["songSearchDown", "Song search isn't working right now. Try again in a minute, or paste a link."],
  ])("writes %s in English as %j", (code, english) => {
    expect(refusalText(sample(code), "en", SPOTIFY_ONLY)).toBe(english);
  });
});

describe("what to paste instead, after a Refusal", () => {
  it("names the switched-on source music apps in German, with oder", () => {
    const apps = [{ id: "spotify" }, { id: "apple" }, { id: "deezer" }] as const;
    expect(refusalText(refused("emptyPasteBox"), "de", apps)).toBe(
      "Noch nichts zum Umwandeln. Füg einen Songlink von Spotify, Apple Music oder Deezer ein oder such nach einem Song.",
    );
  });

  it("says an before a first source music app whose name starts with a vowel", () => {
    expect(refusalText(refused("notALink"), "en", [{ id: "apple" }, { id: "deezer" }])).toBe("That doesn't look like a link. Paste an Apple Music or Deezer song link.");
  });
});

describe("whether trying again can help", () => {
  it("is so only when a music app or the Song search didn't answer, or the Visitor limit was reached", () => {
    expect(REFUSAL_CODES.filter((code) => sample(code).tryAgain)).toEqual(["musicAppNotAnswering", "lookFailed", "songSearchLimit", "songSearchDown"]);
  });
});
