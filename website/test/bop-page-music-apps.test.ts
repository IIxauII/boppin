import { describe, expect, it } from "vitest";
import type { HTMLElement } from "node-html-parser";
import type { Bop } from "@boppin/bop";
import { bopPage, FULL_BOP } from "./bops";
import { eachSays, meta, says, textOf, the } from "./page";

function musicApps(page: HTMLElement): { shown: Array<string | undefined>; more: Array<string | undefined> } {
  const ids = (selector: string) =>
    page.querySelectorAll(selector).map((button) => button.attributes["data-music-app"]);
  return { shown: ids("nav.music-apps > a.music-app"), more: ids("details.more a.music-app") };
}

const musicAppsIn = async (country: string | null | undefined) => musicApps(await bopPage(FULL_BOP, "", { country }));

const DEFAULT_ORDER = {
  shown: ["spotify", "youtube", "apple", "amazon", "deezer"],
  more: ["tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"],
};

describe("a bop page's music apps in the order of the reader's country", () => {
  it('orders them by the reader\'s country, five showing and the rest behind "More apps"', async () => {
    expect(await musicAppsIn("DE")).toEqual({
      shown: ["spotify", "youtube", "amazon", "apple", "deezer"],
      more: ["tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"],
    });
    expect(await musicAppsIn("FR")).toEqual({
      shown: ["spotify", "deezer", "youtube", "apple", "amazon"],
      more: ["qobuz", "tidal", "soundcloud", "audiomack", "bandcamp", "qqmusic"],
    });
    expect(await musicAppsIn("NG")).toEqual({
      shown: ["audiomack", "spotify", "apple", "youtube", "deezer"],
      more: ["tidal", "soundcloud", "bandcamp", "amazon", "qobuz", "qqmusic"],
    });
    expect(await musicAppsIn("KE")).toEqual({
      shown: ["spotify", "audiomack", "apple", "youtube", "deezer"],
      more: ["soundcloud", "bandcamp", "amazon", "tidal", "qobuz", "qqmusic"],
    });
  });

  it("shows QQ Music first in mainland China, the one country it plays in, and the music apps that don't play there last", async () => {
    expect(await musicAppsIn("CN")).toEqual({
      shown: ["qqmusic", "apple", "soundcloud", "audiomack", "bandcamp"],
      more: ["spotify", "youtube", "amazon", "deezer", "tidal", "qobuz"],
    });
    expect(await musicAppsIn("HK")).toEqual({
      shown: ["spotify", "youtube", "apple", "tidal", "soundcloud"],
      more: ["audiomack", "bandcamp", "amazon", "deezer", "qobuz", "qqmusic"],
    });
  });

  it.each([undefined, null, "XX", "T1", "de", "Germany"])(
    "gives the default order to a visit with the country %s",
    async (country) => {
      expect(await musicAppsIn(country)).toEqual(DEFAULT_ORDER);
    },
  );
});

const stackedMarks = async (country: string) =>
  (await bopPage(FULL_BOP, "", { country }))
    .querySelectorAll("details.more summary .stack > span")
    .filter((mark) => mark.querySelector("svg") !== null)
    .map((mark) => mark.getAttribute("class"));

describe('the music apps behind "More apps"', () => {
  it('has no "More apps" for five music apps or fewer', async () => {
    const five: Bop = {
      ...FULL_BOP,
      links: FULL_BOP.links.filter(({ musicApp }) =>
        ["spotify", "apple", "deezer", "youtube", "tidal"].includes(musicApp),
      ),
    };
    const page = await bopPage(five, "", { country: "DE" });
    expect(musicApps(page)).toEqual({ shown: ["spotify", "youtube", "apple", "deezer", "tidal"], more: [] });
    expect(page.querySelectorAll("details, summary")).toEqual([]);
  });

  it('says how many music apps are behind "More apps"', async () => {
    const summary = the(await bopPage(FULL_BOP, "", { country: "DE" }), "details.more > summary");
    expect(textOf(summary)).toContain("More apps");
    expect(says(summary, ".count")).toBe("6");
  });

  it("shows the marks of the music apps behind \"More apps\" on it, but never TIDAL's, whose diamond mustn't be overlapped", async () => {
    expect(await stackedMarks("DE")).toEqual([
      "music-app-soundcloud",
      "music-app-qobuz",
      "music-app-audiomack",
      "music-app-bandcamp",
    ]);
    expect(await stackedMarks("KE")).toEqual([
      "music-app-soundcloud",
      "music-app-bandcamp",
      "music-app-amazon",
      "music-app-qobuz",
    ]);
  });
});

describe("a music app's row, whether it plays in the country or not", () => {
  it("puts the music apps that don't play in the reader's country after the ones that do, looking the same", async () => {
    const page = await bopPage(FULL_BOP, "", { country: "KR" });
    expect(musicApps(page)).toEqual({
      shown: ["youtube", "spotify", "apple", "soundcloud", "audiomack"],
      more: ["bandcamp", "amazon", "deezer", "tidal", "qobuz", "qqmusic"],
    });
    for (const button of page.querySelectorAll("a.music-app")) {
      const classes = [...button.classList.values()].filter((name) => name !== "is-search");
      expect(classes).toEqual(["music-app", `music-app-${button.attributes["data-music-app"]}`]);
    }
    expect(textOf(the(page, "nav.music-apps"))).not.toMatch(/Not in|South Korea/u);
  });

  it('shows TIDAL\'s diamond and the name "Tidal" on the Tidal row, like any other music app: "Tidal search" or "Open in Tidal"', async () => {
    const realTidal: Bop = {
      ...FULL_BOP,
      links: [{ musicApp: "tidal", trackId: "1582390", url: "https://tidal.com/track/1582390", match: "isrc" }],
    };
    const pages = [await bopPage(FULL_BOP), await bopPage(realTidal)];
    const rows = pages.map((page) => the(page, 'a[data-music-app="tidal"]'));
    for (const row of rows) {
      const mark = the(row, "svg.ic");
      expect(mark.attributes).toMatchObject({ viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": "true" });
      expect(mark.querySelector("path")?.getAttribute("d")).toMatch(/^M12 4l-4 4/u);
    }
    expect(rows.flatMap((row) => eachSays(row, ".name"))).toEqual(["Tidal search", "Open in Tidal"]);
  });
});

describe("a bop page's music apps by who asks", () => {
  it("puts the Saved music app first whatever the country, with no tag", async () => {
    const page = await bopPage(FULL_BOP, "", { country: "DE", headers: { Cookie: "saved-music-app=tidal" } });
    expect(musicApps(page)).toEqual({
      shown: ["tidal", "spotify", "youtube", "amazon", "apple"],
      more: ["deezer", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"],
    });
    expect(page.querySelectorAll(".tag")).toEqual([]);
  });

  it("gives a Preview bot the default order, whatever cookie and country its request carries", async () => {
    const page = await bopPage(FULL_BOP, "", {
      country: "FR",
      headers: { Cookie: "saved-music-app=tidal", "User-Agent": "Slackbot-LinkExpanding 1.0" },
    });
    expect(musicApps(page)).toEqual(DEFAULT_ORDER);
    expect(meta(page, "og:title")).toBe("Never Gonna Give You Up – Rick Astley");
  });
});
