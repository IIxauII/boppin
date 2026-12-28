import { beforeEach, describe, expect, it } from "vitest";
import type { LiveMessage } from "@boppin/bop";
import { bodyData, musicAppButtons, pageOf } from "@boppin/website/test/page";
import { resetBops, testStart } from "./bops";
import itunesSearchJson from "./fixtures/itunes-search.json?raw";
import musicBrainzJson from "./fixtures/musicbrainz-isrc.json?raw";
import { appleHeld, HEALTHY, recordedFetcher } from "./helpers";
import { linesDrained } from "./lines";
import { anyList } from "./matchers";
import { musicBrainzHeld, relation } from "./musicbrainz";
import { SPOTIFY_LINK, APPLE_LINK } from "./song-links";
import { setup, paste, listen } from "./router-setup";

beforeEach(resetBops);

describe("a bop page while a look runs", () => {
  it("listens while the paste's look runs, which stores Apple's link after the paste's answer", async () => {
    const apple = appleHeld();
    const { request, settled } = setup(apple.fetch);
    const id = await paste(request, SPOTIFY_LINK);

    const during = await pageOf(await request(`/s/${id}`));
    expect(bodyData(during)).toMatchObject({
      live: `/api/v1/bops/${id}/live`,
      bop: `/api/v1/bops/${id}`,
    });
    expect(musicAppButtons(during).find((button) => button.musicApp === "apple")?.search).toBe(true);

    apple.release();
    await settled();
    await linesDrained();
    const after = await pageOf(await request(`/s/${id}`));
    expect(bodyData(after)).toEqual({ "saved-music-app": "" });
    expect(musicAppButtons(after).find((button) => button.musicApp === "apple")).toEqual({
      musicApp: "apple",
      search: false,
      href: APPLE_LINK,
    });
  });

  it("waits on the page for the Saved music app's real link, and Auto-opens by redirect once it is stored", async () => {
    const apple = appleHeld();
    const { request, settled } = setup(apple.fetch);
    const id = await paste(request, SPOTIFY_LINK);

    const waiting = await request(`/s/${id}`, { headers: { Cookie: "saved-music-app=apple" } });
    expect(waiting.status).toBe(200);
    const page = await pageOf(waiting);
    expect(bodyData(page)).toMatchObject({ "saved-music-app": "apple", "auto-open": "apple" });
    expect(page.querySelectorAll(".notice")).toEqual([]);
    const known = await request(`/s/${id}`, { headers: { Cookie: "saved-music-app=spotify" } });
    expect([known.status, known.headers.get("Location")]).toEqual([302, SPOTIFY_LINK]);

    apple.release();
    await settled();
    const later = await request(`/s/${id}`, { headers: { Cookie: "saved-music-app=apple" } });
    expect(later.status).toBe(302);
    expect(later.headers.get("Location")).toBe(APPLE_LINK);
  });
});

describe("a bop page's real links from MusicBrainz", () => {
  it("shows Qobuz and Audiomack as real links when MusicBrainz has them for the bop's ISRC", async () => {
    const recording = {
      length: 213_573,
      relations: [
        relation("https://open.qobuz.com/track/200804904"),
        relation("https://audiomack.com/rickastley/song/never-gonna-give-you-up"),
      ],
    };
    const musicBrainz = musicBrainzHeld({
      GBARL0600786: { body: JSON.stringify({ isrc: "GBARL0600786", recordings: [recording] }) },
    });
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    musicBrainz.release();
    await linesDrained();

    const shown = musicAppButtons(await pageOf(await request(`/s/${id}`)));
    expect(shown.filter((button) => ["qobuz", "audiomack"].includes(button.musicApp))).toMatchObject([
      { musicApp: "qobuz", search: false, href: "https://open.qobuz.com/track/200804904" },
      { musicApp: "audiomack", search: false, href: "https://audiomack.com/rickastley/song/never-gonna-give-you-up" },
    ]);
  });
});

describe("a bop page shown before its real links are found", () => {
  it("swaps in the real links MusicBrainz knows by ISRC on a bop page shown before they were found", async () => {
    const musicBrainz = musicBrainzHeld({ GBARL0600786: { body: musicBrainzJson } });
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();

    const shown = await pageOf(await request(`/s/${id}`));
    expect(bodyData(shown)).toMatchObject({ live: `/api/v1/bops/${id}/live` });
    expect(
      musicAppButtons(shown)
        .filter((button) => button.search)
        .map((button) => button.musicApp),
    ).toEqual(["youtube", "amazon", "tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"]);
    const live = await listen(request, id);

    musicBrainz.release();
    await linesDrained();
    await live.closed;
    const [snapshot, ...later] = live.messages;
    expect(snapshot).toEqual({ type: "snapshot", links: anyList() });
    expect(later).toEqual<LiveMessage[]>([
      {
        type: "link",
        links: [
          { id: "youtube", url: "https://music.youtube.com/watch?v=Om61naQC8is" },
          { id: "tidal", url: "https://tidal.com/track/490851477" },
        ],
      },
      { type: "done" },
    ]);
    const after = await pageOf(await request(`/s/${id}`));
    expect(bodyData(after)).toEqual({ "saved-music-app": "" });
    expect(
      musicAppButtons(after)
        .filter((button) => button.search)
        .map((button) => button.musicApp),
    ).toEqual(["amazon", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"]);
  });
});

describe("opening a due bop's page", () => {
  it("starts a re-check when a person opens a due bop, and not for a Preview bot or a HEAD", async () => {
    let clock = testStart();
    let itunes = JSON.stringify({ resultCount: 0, results: [] });
    const fake = recordedFetcher({ ...HEALTHY, "https://itunes.apple.com/search": () => ({ body: itunes }) });
    const { request, settled } = setup(fake.fetch, { now: () => clock });
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    itunes = itunesSearchJson;
    clock += 25 * 60 * 60 * 1000;
    const calls = fake.calls.length;

    const byHead = await request(`/s/${id}`, { method: "HEAD" });
    expect(byHead.status).toBe(200);
    await settled();
    expect(fake.calls).toHaveLength(calls);

    const byBot = await pageOf(await request(`/s/${id}`, { headers: { "User-Agent": "WhatsApp/2.23.20.0 A" } }));
    expect(bodyData(byBot)).toEqual({ "saved-music-app": "" });
    await settled();
    expect(fake.calls).toHaveLength(calls);

    const byPerson = await pageOf(await request(`/s/${id}`));
    expect(bodyData(byPerson)).toMatchObject({ live: `/api/v1/bops/${id}/live` });
    await settled();
    expect(fake.calls.slice(calls)).toEqual([expect.stringContaining("https://itunes.apple.com/search")]);
    expect(
      musicAppButtons(await pageOf(await request(`/s/${id}`))).find((button) => button.musicApp === "apple")?.search,
    ).toBe(false);
  });
});
