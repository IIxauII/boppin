import { describe, expect, it } from "vitest";
import savedMusicAppFirst from "../cases/saved-music-app-first.json";
import { countryOrder, inReaderOrder, musicAppsToShow, type MusicAppId } from "../src";

interface Case {
  readonly builds: readonly string[];
  readonly savedMusicApp: string | null;
  readonly workerOrder: readonly string[];
  readonly shown: number;
  readonly shows: readonly string[];
  readonly moreApps: readonly string[];
}

const CASES: readonly Case[] = savedMusicAppFirst.cases;

const link = (musicApp: MusicAppId) => ({ musicApp });

describe(`the Saved music app first (saved-music-app-first.json): ${savedMusicAppFirst.rule}`, () => {
  const cases = CASES.filter((one) => one.builds.includes("website"));

  it("has cases", () => {
    expect(cases.length).toBeGreaterThan(0);
  });

  it.each(cases)(
    "Saved music app $savedMusicApp, Worker order $workerOrder, shown $shown → shows $shows, More apps $moreApps",
    ({ savedMusicApp, workerOrder, shown, shows, moreApps }) => {
      expect(musicAppsToShow(workerOrder, savedMusicApp, shown)).toEqual({ shows, moreApps });
    },
  );
});

describe("a bop's links in the reader's order", () => {
  const links = (["tidal", "deezer", "apple", "amazon", "youtube", "spotify"] as const).map((id) => link(id));

  it("follows the country's order and puts those past the fifth under more", () => {
    expect(inReaderOrder(links, { country: "DE", savedMusicApp: null })).toEqual({
      shown: [link("spotify"), link("youtube"), link("amazon"), link("apple"), link("deezer")],
      more: [link("tidal")],
    });
  });

  it("puts the Saved music app's link first", () => {
    expect(inReaderOrder(links, { country: "DE", savedMusicApp: "tidal" }).shown[0]).toEqual(link("tidal"));
  });
});

describe("countryOrder normalizes country codes", () => {
  it("matches lower-case and padded country codes to upper-case ones", () => {
    expect(countryOrder("de")).toEqual(countryOrder("DE"));
    expect(countryOrder(" fr ")).toEqual(countryOrder("FR"));
  });

  it("treats empty and blank strings as no country", () => {
    expect(countryOrder("")).toEqual(countryOrder(null));
    expect(countryOrder("   ")).toEqual(countryOrder(null));
  });
});
