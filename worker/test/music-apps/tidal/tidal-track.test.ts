import { describe, expect, it } from "vitest";
import tokenJson from "../../fixtures/tidal-token.json?raw";
import tracksJson from "../../fixtures/tidal-tracks-isrc.json?raw";
import track from "../../fixtures/tidal-track.json";
import trackJson from "../../fixtures/tidal-track.json?raw";
import type { Recorded } from "../../helpers";
import { TOKEN_URL, tidalLookups, tokens, tokenCalls, THROTTLED } from "./tidal";

const withTrack = (change: (document: TrackDocument) => TrackDocument): Recorded => ({
  body: JSON.stringify(change(track)),
});

const TRACK_URL = "https://openapi.tidal.com/v2/tracks/";

interface TrackDocument {
  readonly data: {
    readonly id: string;
    readonly attributes: {
      readonly title: string;
      readonly version?: string;
      readonly duration: string;
      readonly isrc?: string;
    };
    readonly relationships: {
      readonly artists: { readonly data: ReadonlyArray<{ readonly id: string; readonly type: string }> };
    };
  };
  readonly included: ReadonlyArray<{
    readonly id: string;
    readonly type: string;
    readonly attributes: { readonly name: string };
  }>;
}

describe("a pasted TIDAL track", () => {
  it("is read in one call, with its artists, as details to find the song by and not to keep", async () => {
    const { sent, read } = tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [TRACK_URL]: { body: trackJson } });
    expect(await read()).toEqual({
      ok: true,
      meta: {
        title: "Never Gonna Give You Up",
        artist: "Rick Astley",
        album: null,
        durationMs: 213_000,
        artworkUrl: null,
        isrc: "GBARL0600786",
        notKept: true,
      },
      link: { musicApp: "tidal", trackId: "1781883", url: "https://tidal.com/track/1781883", match: "source" },
      calls: 2,
    });
    expect(sent[1]!.url).toBe("https://openapi.tidal.com/v2/tracks/1781883?countryCode=DE&include=artists");
    expect(sent[1]!.headers.get("Authorization")).toBe("Bearer REMOVED-TOKEN-1");
  });

  it("names its artists in TIDAL's order, puts its version in the title, and reads a length of an hour or more", async () => {
    const answer = withTrack(({ data, included, ...rest }) => ({
      ...rest,
      data: {
        ...data,
        attributes: { ...data.attributes, version: "Remastered", duration: "PT1H2M3S" },
        relationships: {
          ...data.relationships,
          artists: {
            ...data.relationships.artists,
            data: [
              { id: "2", type: "artists" },
              { id: "4356", type: "artists" },
            ],
          },
        },
      },
      included: [...included, { id: "2", type: "artists", attributes: { name: "Kimbra" } }],
    }));
    const { read } = tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [TRACK_URL]: answer });
    expect(await read()).toMatchObject({
      ok: true,
      meta: { title: "Never Gonna Give You Up (Remastered)", artist: "Kimbra, Rick Astley", durationMs: 3_723_000 },
    });
  });
});

describe("a pasted TIDAL track: ISRC validation", () => {
  it("normalizes a hyphenated ISRC and ignores a bogus one", async () => {
    const hyphenated = withTrack(({ data, ...rest }) => ({
      ...rest,
      data: { ...data, attributes: { ...data.attributes, isrc: "gb-arl-06-00786" } },
    }));
    const bogus = withTrack(({ data, ...rest }) => ({
      ...rest,
      data: { ...data, attributes: { ...data.attributes, isrc: "NONE" } },
    }));
    expect(await tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [TRACK_URL]: hyphenated }).read()).toMatchObject({
      ok: true,
      meta: { isrc: "GBARL0600786" },
    });
    expect(await tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [TRACK_URL]: bogus }).read()).toMatchObject({
      ok: true,
      meta: { isrc: null },
    });
  });
});

describe("a pasted TIDAL track: the calls, and how they fail", () => {
  it("shares the finder's token", async () => {
    const { sent, find, read } = tidalLookups({
      [TOKEN_URL]: tokens("first"),
      "https://openapi.tidal.com/v2/tracks?": { body: tracksJson },
      [TRACK_URL]: { body: trackJson },
    });
    await find();
    expect(await read()).toMatchObject({ ok: true, calls: 1 });
    expect(tokenCalls(sent)).toBe(1);
  });

  it.each([
    ["TIDAL has no such track", { status: 404 }, { code: "musicAppHasNoSong", values: { musicApp: "Tidal" } }],
    ["TIDAL refuses twice", THROTTLED, { code: "musicAppNotAnswering", values: {} }],
    ["TIDAL fails", { status: 503 }, { code: "musicAppNotAnswering", values: {} }],
  ])(
    "fails the paste with a message for the person when %s",
    async (_, answer: Recorded, failure: Readonly<Record<string, unknown>>) => {
      const { read } = tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [TRACK_URL]: answer });
      expect(await read()).toMatchObject({ ok: false, refused: failure });
    },
  );

  it.each([
    ["an answer for another track", withTrack(({ data, ...rest }) => ({ ...rest, data: { ...data, id: "1" } }))],
    [
      "an answer without a title",
      withTrack(({ data, ...rest }) => ({ ...rest, data: { ...data, attributes: { ...data.attributes, title: "" } } })),
    ],
  ])("takes %s as TIDAL failing, not as a message for the person", async (_, answer) => {
    const { logged, read } = tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [TRACK_URL]: answer });
    expect(await read()).toMatchObject({ ok: false, refused: null });
    expect(logged).toContainEqual({ event: "lookup_failed", error: "TIDAL's answer for track 1781883 changed shape" });
  });
});
