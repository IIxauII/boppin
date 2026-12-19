import { describe, expect, it } from "vitest";
import { FINDERS, findRealLinks } from "../../src/finders/real-links";
import type { LinksFound } from "../../src/music-apps/finder-types";
import type { MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../../src/lib/types";
import { SOURCE, finder } from "./finder-doubles";

describe("the finder list", () => {
  it("names every finder once, in list order", () => {
    expect(FINDERS.map(({ name }) => name)).toEqual([
      "deezer",
      "apple",
      "tidal",
      "musicbrainz",
      "youtube",
      "qqmusic",
      "bandcamp",
    ]);
  });
});

const NOTHING: LinksFound = { links: [], details: {}, failed: false, calls: 0 };

function steps(answers: Readonly<Record<string, Partial<LinksFound> | (() => Promise<Partial<LinksFound>>)>> = {}) {
  const asked: Array<{ readonly finder: string; readonly details: TrackMeta }> = [];
  return {
    asked,
    findLinks: async (name: string, details: TrackMeta): Promise<LinksFound> => {
      asked.push({ finder: name, details });
      const answer = answers[name] ?? {};
      return { ...NOTHING, ...(typeof answer === "function" ? await answer() : answer) };
    },
  };
}

describe("the finders the real-link scheduler asks", () => {
  const needsIsrc = finder("byIsrc", ["tidal"], (details) => details.isrc !== null);

  it("asks a finder only when it covers a music app still missing a real link", async () => {
    const step = steps();
    const finders = [finder("deezer", ["deezer"]), finder("apple", ["apple"]), finder("both", ["tidal", "youtube"])];
    await findRealLinks(SOURCE, ["apple", "youtube"], step.findLinks, finders);
    expect(step.asked.map((asked) => asked.finder)).toEqual(["apple", "both"]);
  });

  it("starts a finder that needs an ISRC once another finder's answer gives one, with that ISRC", async () => {
    const step = steps({ deezer: { details: { isrc: "GBARL0600786", album: "Whenever You Need Somebody" } } });
    await findRealLinks(SOURCE, ["deezer", "tidal"], step.findLinks, [needsIsrc, finder("deezer", ["deezer"])]);
    expect(step.asked).toEqual([
      { finder: "deezer", details: SOURCE },
      { finder: "byIsrc", details: { ...SOURCE, isrc: "GBARL0600786", album: "Whenever You Need Somebody" } },
    ]);
  });

  it("starts a finder that needs an ISRC at once when the details already carry one", async () => {
    const slow = Promise.withResolvers<Partial<LinksFound>>();
    const step = steps({ deezer: () => slow.promise });
    const known = { ...SOURCE, isrc: "GBARL0600786" };
    const done = findRealLinks(known, ["deezer", "tidal"], step.findLinks, [finder("deezer", ["deezer"]), needsIsrc]);
    await Promise.resolve();
    expect(step.asked.map((asked) => asked.finder)).toEqual(["deezer", "byIsrc"]);
    slow.resolve({});
    await done;
  });

  it("skips a finder that can never run, without counting it as failed", async () => {
    const step = steps();
    const result = await findRealLinks(SOURCE, ["tidal"], step.findLinks, [needsIsrc]);
    expect(step.asked).toEqual([]);
    expect(result).toEqual({ links: [], details: {}, failed: false });
  });
});

const deezerLink = (id: string, match: MusicAppLink["match"]): MusicAppLink => ({
  musicApp: "deezer",
  trackId: id,
  url: `https://www.deezer.com/track/${id}`,
  match,
});

const appleLink = (id: string): MusicAppLink => ({
  musicApp: "apple",
  trackId: id,
  url: `https://music.apple.com/de/song/${id}`,
  match: "fuzzy",
});

describe("what the real-link scheduler makes of the answers", () => {
  it("merges details in the finder list's order, whichever answer arrives first", async () => {
    const first = Promise.withResolvers<Partial<LinksFound>>();
    const step = steps({
      first: () => first.promise,
      second: { details: { album: "Second's album", artworkUrl: "https://e-cdns-images.dzcdn.net/x.jpg" } },
    });
    const done = findRealLinks(SOURCE, ["deezer", "apple"], step.findLinks, [
      finder("first", ["deezer"]),
      finder("second", ["apple"]),
    ]);
    await scheduler.wait(0);
    first.resolve({ details: { album: "First's album" } });
    expect((await done).details).toEqual({
      album: "First's album",
      artworkUrl: "https://e-cdns-images.dzcdn.net/x.jpg",
    });
  });

  it("keeps the stronger of two links for one music app, and the earlier finder's on a tie", async () => {
    const finders = [finder("a", ["deezer", "apple"]), finder("b", ["deezer", "apple"]), finder("c", ["deezer"])];
    const step = steps({
      a: { links: [deezerLink("1", "fuzzy"), appleLink("1")] },
      b: { links: [deezerLink("2", "isrc"), appleLink("2")] },
      c: { links: [deezerLink("3", "isrc")] },
    });
    const result = await findRealLinks(SOURCE, ["deezer", "apple"], step.findLinks, finders);
    expect(result.links).toEqual([deezerLink("2", "isrc"), appleLink("1")]);
  });

  it("drops links for a music app that wasn't missing, and links off the music app's own host", async () => {
    const offHost: MusicAppLink = { ...deezerLink("2", "isrc"), url: "https://evil.example/track/2" };
    const step = steps({ a: { links: [appleLink("1"), offHost] } });
    const result = await findRealLinks(SOURCE, ["deezer"], step.findLinks, [finder("a", ["deezer", "apple"])]);
    expect(result.links).toEqual([]);
  });

  it("reports a finder that failed", async () => {
    const step = steps({ deezer: { failed: true, calls: 1 }, apple: { calls: 2 } });
    const result = await findRealLinks(SOURCE, ["deezer", "apple"], step.findLinks, [
      finder("deezer", ["deezer"]),
      finder("apple", ["apple"]),
    ]);
    expect(result).toMatchObject({ failed: true });
  });
});

describe("the links the real-link scheduler hands on early", () => {
  it("hands on each music app's link as soon as every finder covering that music app has answered", async () => {
    const appleAnswer = Promise.withResolvers<Partial<LinksFound>>();
    const handed: string[][] = [];
    const step = steps({
      deezer: { links: [deezerLink("1", "fuzzy")] },
      apple: () => appleAnswer.promise,
    });
    const pending = findRealLinks(
      SOURCE,
      ["deezer", "apple"],
      step.findLinks,
      [finder("deezer", ["deezer"]), finder("apple", ["apple"])],
      (links) => {
        handed.push(links.map((found) => found.musicApp));
        return Promise.resolve();
      },
    );
    await scheduler.wait(0);
    expect(handed).toEqual([["deezer"]]);
    appleAnswer.resolve({ links: [appleLink("1")] });
    await pending;
    expect(handed).toEqual([["deezer"], ["apple"]]);
  });

  it("holds a music app's link until its other finder answers, then hands on the stronger one", async () => {
    const handed: (readonly MusicAppLink[])[] = [];
    const strong = { ...appleLink("2"), match: "isrc" as const };
    const step = steps({ first: { links: [appleLink("1")] }, second: () => Promise.resolve({ links: [strong] }) });
    await findRealLinks(
      SOURCE,
      ["apple"],
      step.findLinks,
      [finder("first", ["apple"]), finder("second", ["apple"])],
      (links) => {
        handed.push(links);
        return Promise.resolve();
      },
    );
    expect(handed).toEqual([[strong]]);
  });
});
