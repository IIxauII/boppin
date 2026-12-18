import { describe, expect, it } from "vitest";
import { searchLink } from "../src/music-apps/music-app-links";
import type { MusicAppId } from "@boppin/catalog";
import type { Bop } from "@boppin/bop";
import { matched } from "./helpers";
import { ID, BOP, store, type Visit, visit } from "./bop-page-visits";

const EVERY_MUSIC_APP: readonly MusicAppId[] = [
  "spotify",
  "apple",
  "deezer",
  "youtube",
  "tidal",
  "amazon",
  "soundcloud",
  "qobuz",
  "audiomack",
  "bandcamp",
  "qqmusic",
];
/** A link for every music app, stored in the Catalog's own order. */
const FULL_BOP: Bop = {
  ...BOP,
  links: EVERY_MUSIC_APP.map(
    (musicApp) => BOP.links.find((link) => link.musicApp === musicApp) ?? searchLink(musicApp, BOP.recording),
  ),
};

const musicAppIds = (part: string) =>
  [...part.matchAll(/<a class="music-app [^>]*data-music-app="(\w+)"/gu)].map((match) => match[1] ?? "");

/** A bop page's music apps top to bottom: the buttons that show, and the ones behind "More apps". */
function musicApps(page: string): { shown: string[]; more: string[] } {
  const [shown = "", more = ""] = page.split("<details");
  return { shown: musicAppIds(shown), more: musicAppIds(more) };
}

async function musicAppsFor(init: Visit, bop: Bop = FULL_BOP): Promise<{ shown: string[]; more: string[] }> {
  const response = await visit(ID, store(false, bop).open, { query: "?show=1", ...init });
  expect(response.status).toBe(200);
  return musicApps(await response.text());
}

describe("bopPageRoute: the music apps in the order of the reader's country", () => {
  it('orders them by the reader\'s country, five showing and the rest behind "More apps"', async () => {
    expect(await musicAppsFor({ country: "DE" })).toEqual({
      shown: ["spotify", "youtube", "amazon", "apple", "deezer"],
      more: ["tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"],
    });
    expect(await musicAppsFor({ country: "FR" })).toEqual({
      shown: ["spotify", "deezer", "youtube", "apple", "amazon"],
      more: ["qobuz", "tidal", "soundcloud", "audiomack", "bandcamp", "qqmusic"],
    });
    expect(await musicAppsFor({ country: "NG" })).toEqual({
      shown: ["audiomack", "spotify", "apple", "youtube", "deezer"],
      more: ["tidal", "soundcloud", "bandcamp", "amazon", "qobuz", "qqmusic"],
    });
    expect(await musicAppsFor({ country: "KE" })).toEqual({
      shown: ["spotify", "audiomack", "apple", "youtube", "deezer"],
      more: ["soundcloud", "bandcamp", "amazon", "tidal", "qobuz", "qqmusic"],
    });
  });

  it("shows QQ Music first in mainland China, the one country it plays in, and the music apps that don't play there last", async () => {
    expect(await musicAppsFor({ country: "CN" })).toEqual({
      shown: ["qqmusic", "apple", "soundcloud", "audiomack", "bandcamp"],
      more: ["spotify", "youtube", "amazon", "deezer", "tidal", "qobuz"],
    });
    expect(await musicAppsFor({ country: "HK" })).toEqual({
      shown: ["spotify", "youtube", "apple", "tidal", "soundcloud"],
      more: ["audiomack", "bandcamp", "amazon", "deezer", "qobuz", "qqmusic"],
    });
  });

  it.each([undefined, null, "XX", "T1", "de", "Germany"])(
    "gives the default order to a visit with the country %s",
    async (country) => {
      expect(await musicAppsFor({ country })).toEqual({
        shown: ["spotify", "youtube", "apple", "amazon", "deezer"],
        more: ["tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"],
      });
    },
  );
});

const stackedMarks = async (country: string) => {
  const page = await (await visit(ID, store(false, FULL_BOP).open, { query: "?show=1", country })).text();
  const marks = matched(/<span class="stack">(.*?)<\/span>More apps/su, page);
  return [...marks.matchAll(/<span class="music-app-(\w+)"><svg /gu)].map((match) => match[1]);
};

describe('bopPageRoute: the music apps behind "More apps"', () => {
  it('has no "More apps" for five music apps or fewer', async () => {
    const five: Bop = { ...FULL_BOP, links: FULL_BOP.links.slice(0, 5) };
    const page = await (await visit(ID, store(false, five).open, { country: "DE" })).text();
    expect(musicApps(page)).toEqual({ shown: ["spotify", "youtube", "apple", "deezer", "tidal"], more: [] });
    expect(page).not.toContain("<summary");
  });

  it('says how many music apps are behind "More apps"', async () => {
    const page = await (await visit(ID, store(false, FULL_BOP).open, { country: "DE" })).text();
    expect(page).toMatch(/<summary>.*More apps<span class="count">6<\/span>.*<\/summary>/su);
  });

  it("shows the marks of the music apps behind \"More apps\" on it, but never TIDAL's, whose diamond mustn't be overlapped", async () => {
    expect(await stackedMarks("DE")).toEqual(["soundcloud", "qobuz", "audiomack", "bandcamp"]);
    expect(await stackedMarks("KE")).toEqual(["soundcloud", "bandcamp", "amazon", "qobuz"]);
  });
});

/** One music app's button on a bop page, from its opening tag to its closing one. */
function musicAppRow(page: string, musicApp: MusicAppId): string {
  return new RegExp(`<a class="music-app [^>]*data-music-app="${musicApp}".*?</a>`, "su").exec(page)?.[0] ?? "";
}

describe("bopPageRoute: a music app's row, whether it plays in the country or not", () => {
  it("puts the music apps that don't play in the reader's country after the ones that do, looking the same", async () => {
    // South Korea: no Amazon Music, Deezer, Tidal or Qobuz.
    const response = await visit(ID, store(false, FULL_BOP).open, { country: "KR" });
    const page = await response.text();
    expect(musicApps(page)).toEqual({
      shown: ["youtube", "spotify", "apple", "soundcloud", "audiomack"],
      more: ["bandcamp", "amazon", "deezer", "tidal", "qobuz", "qqmusic"],
    });
    const classes = [...page.matchAll(/<a class="music-app music-app-(\w+)([^"]*)"/gu)].map((match) => match[2]);
    expect(new Set(classes)).toEqual(new Set(["", " is-search"]));
    expect(page).not.toMatch(/Not in|South Korea/u);
  });

  it('shows TIDAL\'s diamond and the name "Tidal" on the Tidal row, like any other music app: "Tidal search" or "Open in Tidal"', async () => {
    const realTidal: Bop = {
      ...BOP,
      links: [
        ...BOP.links.filter((link) => link.musicApp !== "tidal"),
        { musicApp: "tidal", trackId: "1582390", url: "https://tidal.com/track/1582390", match: "isrc" },
      ],
    };
    const rows = await Promise.all(
      [BOP, realTidal].map(async (bop) =>
        musicAppRow(await (await visit(ID, store(false, bop).open, { query: "?show=1" })).text(), "tidal"),
      ),
    );
    for (const row of rows)
      expect(row).toMatch(
        /^<a [^>]*><svg class="ic" viewBox="0 0 24 24" [^>]*fill="currentColor" aria-hidden="true"[^>]*><path d="M12 4l-4 4/u,
      );
    expect(rows[0]).toContain('<span class="name">Tidal<span class="sr-only"> search</span></span>');
    expect(rows[1]).toContain('<span class="name"><span class="sr-only">Open in </span>Tidal</span>');
  });
});

describe("bopPageRoute: the music apps by who asks", () => {
  it("puts the Saved music app first whatever the country, with no tag", async () => {
    const response = await visit(ID, store(false, FULL_BOP).open, {
      country: "DE",
      headers: { Cookie: "saved-music-app=tidal" },
    });
    const page = await response.text();
    expect(musicApps(page)).toEqual({
      shown: ["tidal", "spotify", "youtube", "amazon", "apple"],
      more: ["deezer", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"],
    });
    expect(page).not.toContain('class="tag"');
  });

  it("gives a Preview bot the default order, whatever cookie and country its request carries", async () => {
    const page = await (
      await visit(ID, store(false, FULL_BOP).open, {
        country: "FR",
        headers: { Cookie: "saved-music-app=tidal", "User-Agent": "Slackbot-LinkExpanding 1.0" },
      })
    ).text();
    expect(musicApps(page)).toEqual({
      shown: ["spotify", "youtube", "apple", "amazon", "deezer"],
      more: ["tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"],
    });
    expect(page).toContain('<meta property="og:title" content="Never Gonna Give You Up – Rick Astley">');
  });
});

describe("bopPageRoute: what may keep the page", () => {
  it("sends the page private and unstored", async () => {
    const response = await visit(ID, store(false, FULL_BOP).open, { country: "DE" });
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });
});
