import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { looksEnded, resetBops } from "./bops";
import blindingLigJson from "./fixtures/deezer-suggest-blinding-lig.json?raw";
import deezerBlindingLightsJson from "./fixtures/deezer-track-blinding-lights.json?raw";
import hallelujahJeffBuckleyJson from "./fixtures/deezer-songs-hallelujah-jeff-buckley.json?raw";
import neverGonnaJson from "./fixtures/deezer-songs-never-gonna-give-you-up.json?raw";
import { HEALTHY, recordedFetcher, testRouter, type Recorded } from "./helpers";

const ORIGIN = "https://boppin.test";
const BLINDING_LIG = "https://api.deezer.com/search?q=blinding%20lig&limit=5";
const BLINDING_LIGHTS = "https://api.deezer.com/search?q=blinding%20lights&limit=5";
const HALLELUJAH_JEFF_BUCKLEY = "https://api.deezer.com/search?q=hallelujah%20jeff%20buckley&limit=5";
const NEVER_GONNA = "https://api.deezer.com/search?q=never%20gonna%20give%20you%20up&limit=5";

interface Row {
  link: string;
  title: string;
  artist: string;
  album: string | null;
  cover: string | null;
}

function setup(routes: Record<string, Recorded | (() => Recorded)>, options: { now?: () => number } = {}) {
  const fake = recordedFetcher(routes);
  const logged: Array<Record<string, unknown>> = [];
  const router = testRouter(fake.fetch, { log: (entry) => void logged.push(entry), now: options.now });
  const contexts: ExecutionContext[] = [];
  const request = (path: string, init: RequestInit = {}) => {
    const ctx = createExecutionContext();
    contexts.push(ctx);
    return router.fetch(new Request(`${ORIGIN}${path}`, init), env, ctx);
  };
  const post = (path: string, body: Record<string, string>, init: RequestInit = {}) =>
    request(path, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(body).toString(),
      ...init,
    });
  const suggest = (words: string, init: RequestInit = {}) => post("/api/suggest", { q: words }, init);
  const settled = () => Promise.all(contexts.map((ctx) => waitOnExecutionContext(ctx)));
  return {
    suggest,
    submit: (text: string) => post("/api/paste", { url: text }),
    request,
    settled,
    calls: fake.calls,
    logged,
  };
}

beforeEach(async () => {
  await resetBops();
});

/** The local limiter keeps its counts for the whole run, so each test is a visitor of its own. */
function fromNewVisitor(): RequestInit {
  return { headers: { "Content-Type": "application/x-www-form-urlencoded", "CF-Connecting-IP": crypto.randomUUID() } };
}

/** The suggestion rows in an answer, in order: each one's link and what it shows. */
function rows(fragment: string): Row[] {
  return [
    ...fragment.matchAll(
      /<li class="song" role="option" id="suggest-\d+" aria-selected="false" data-link="([^"]+)">([\s\S]*?)<\/li>/gu,
    ),
  ].map((match) => {
    const inner = match[2] as string;
    return {
      link: match[1] as string,
      title: /<span class="song-title">([^<]*)<\/span>/u.exec(inner)?.[1] ?? "",
      artist: /<span class="song-artist">([^<]*)<\/span>/u.exec(inner)?.[1] ?? "",
      album: /<span class="song-album">([^<]*)<\/span>/u.exec(inner)?.[1] ?? null,
      cover: /<img [^>]*src="([^"]+)"/u.exec(inner)?.[1] ?? null,
    };
  });
}

describe("suggestions as you type", () => {
  it("asks Deezer's search for five songs and answers with their rows, The Weeknd's first", async () => {
    const { suggest, calls } = setup({ [BLINDING_LIG]: { body: blindingLigJson } });

    const response = await suggest("blinding lig");

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(calls).toEqual([BLINDING_LIG]);
    const shown = rows(await response.text());
    expect(shown.map((row) => `${row.title} – ${row.artist}`)).toEqual([
      "Blinding Lights – The Weeknd",
      "Blinding Lights – Emily Dawn",
      "Blinding Lights (Country Version) – Tebey",
      "Blinding Lights (Acoustic Version) – Victoria Voss",
      "Blinding Lights – Loi",
    ]);
    expect(shown[0]).toEqual({
      link: "https://www.deezer.com/track/908604612",
      title: "Blinding Lights",
      artist: "The Weeknd",
      album: null,
      cover: "https://cdn-images.dzcdn.net/images/cover/fd00ebd6d30d7253f813dba3bb1c66a9/250x250-000000-80-0-0.jpg",
    });
  });

  it("answers 200 and no rows when Deezer finds nothing", async () => {
    const { suggest } = setup({
      "https://api.deezer.com/search?q=zzqxv%20blorp&limit=5": { body: '{"data":[],"total":0}' },
    });

    const response = await suggest("zzqxv blorp");

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
  });

  it("asks Deezer nothing for fewer than three characters, or for a link", async () => {
    const { suggest, calls } = setup({});

    for (const typed of ["bl", " é ", "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", "USUG11904206"]) {
      const response = await suggest(typed);
      expect(response.status, typed).toBe(200);
      expect(await response.text(), typed).toBe("");
    }
    expect(calls).toEqual([]);
  });

  it("marks the answer for a link as a paste, a bare host and path included, and for words doesn't", async () => {
    const { suggest } = setup({
      [BLINDING_LIG]: { body: blindingLigJson },
      "https://api.deezer.com/search?q=example.com%2Fsong&limit=5": { body: '{"data":[]}' },
    });

    for (const typed of [
      "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
      "USUG11904206",
      "deezer.com/track/908604612",
      "open.spotify.com/album/6N9PS4QXF1D0OWPk0Sxtb4",
    ]) {
      expect((await suggest(typed)).headers.get("X-Boppin-Paste"), typed).toBe("1");
    }
    for (const typed of ["blinding lig", "bl", "example.com/song"]) {
      expect((await suggest(typed)).headers.get("X-Boppin-Paste"), typed).toBeNull();
    }
  });

  it("answers no rows and asks Deezer nothing for text a paste would be refused for", async () => {
    const { suggest, calls } = setup({});
    const texts = {
      "Deezer's bare host": "deezer.com",
      "YouTube's bare host": "youtube.com",
      "Spotify's bare host": "open.spotify.com",
      "a bare short-link host": "spotify.link",
      "more than 2048 characters": "blinding lights ".repeat(129),
      "nothing but spaces": "   ",
      "a link to an unknown site": "https://example.com/blinding-lights",
      "a Spotify URI that is not a song": "spotify:album:4yP0hdKOZPNshxUOjY0cZj",
    };

    for (const [what, typed] of Object.entries(texts)) {
      const response = await suggest(typed);
      expect(response.status, what).toBe(200);
      expect(response.headers.get("Cache-Control"), what).toBe("no-store");
      expect(await response.text(), what).toBe("");
    }
    expect(calls).toEqual([]);
  });

  it("leaves out a hit without an ISRC and a second hit with the same ISRC", async () => {
    const body = JSON.parse(blindingLigJson) as { data: Array<{ isrc?: string }> };
    delete body.data[1]!.isrc;
    body.data[3]!.isrc = body.data[2]!.isrc!;
    const { suggest } = setup({ [BLINDING_LIG]: { body: JSON.stringify(body) } });

    const shown = rows(await (await suggest("blinding lig")).text());

    expect(shown.map((row) => row.artist)).toEqual(["The Weeknd", "Tebey", "Loi"]);
  });

  it("logs only how many characters were typed and how many hits came back, never the words", async () => {
    const { suggest, logged } = setup({ [BLINDING_LIG]: { body: blindingLigJson } });

    await suggest("blinding lig");

    expect(logged).toEqual([{ event: "song_suggest", chars: 12, hits: 5 }]);
  });

  it("answers 503 when Deezer fails, and logs Deezer's error without the words", async () => {
    const { suggest, logged } = setup({
      [BLINDING_LIG]: () => {
        throw new Error(`fetch to ${BLINDING_LIG} failed for "blinding lig"`);
      },
    });

    const response = await suggest("blinding lig");

    expect(response.status).toBe(503);
    expect(rows(await response.text())).toEqual([]);
    expect(JSON.stringify(logged)).not.toMatch(/blinding/iu);
    expect(logged).toEqual([
      {
        event: "song_suggest_failed",
        chars: 12,
        error: 'fetch to https://api.deezer.com/search?q=<words>&limit=5 failed for "<words>"',
      },
    ]);
  });

  it("answers 429 past 60 suggestion calls a minute from one visitor, asking Deezer nothing", async () => {
    const { suggest, calls } = setup({ [BLINDING_LIG]: { body: blindingLigJson } });
    const visitor = fromNewVisitor();
    for (let i = 0; i < 60; i++) expect(rows(await (await suggest("blinding lig", visitor)).text())).toHaveLength(5);

    const refused = await suggest("blinding lig", visitor);

    expect(refused.status).toBe(429);
    expect(refused.headers.get("Cache-Control")).toBe("no-store");
    expect(rows(await refused.text())).toEqual([]);
    expect(calls).toHaveLength(60);
    expect(rows(await (await suggest("blinding lig", fromNewVisitor())).text())).toHaveLength(5);
  });

  it("answers 503 and asks Deezer nothing after a Deezer 429 until its Retry-After is over", async () => {
    let now = 1_000_000;
    const { suggest, calls } = setup(
      {
        [BLINDING_LIG]: { body: blindingLigJson },
        [BLINDING_LIGHTS]: { status: 429, headers: { "Retry-After": "30" } },
      },
      { now: () => now },
    );
    const refusedByDeezer = await suggest("blinding lights");

    now += 29_000;
    const during = await suggest("blinding lig");
    now += 2_000;
    const after = await suggest("blinding lig");

    expect(refusedByDeezer.status).toBe(503);
    expect(during.status).toBe(503);
    expect(during.headers.get("Cache-Control")).toBe("no-store");
    expect(rows(await during.text())).toEqual([]);
    expect(after.status).toBe(200);
    expect(rows(await after.text())).toHaveLength(5);
    expect(calls).toEqual([BLINDING_LIGHTS, BLINDING_LIG]);
  });

  it("doesn't count a call Deezer's throttling turned away against the visitor's limit", async () => {
    let now = 1_000_000;
    const { suggest } = setup(
      {
        [BLINDING_LIG]: { body: blindingLigJson },
        [BLINDING_LIGHTS]: { status: 429, headers: { "Retry-After": "30" } },
      },
      { now: () => now },
    );
    await suggest("blinding lights");
    const visitor = fromNewVisitor();
    for (let i = 0; i < 60; i++) await suggest("blinding lig", visitor);

    now += 31_000;

    expect(rows(await (await suggest("blinding lig", visitor)).text())).toHaveLength(5);
  });

  it("takes only a form post", async () => {
    const { suggest } = setup({});

    expect((await suggest("blinding lig", { method: "GET", body: null })).status).toBe(405);
    expect((await suggest("blinding lig", { headers: { "Content-Type": "application/json" } })).status).toBe(400);
  });

  it("shows the album on two rows with the same title and artist, and on no other row", async () => {
    // Five of the recorded hits for these words: Deezer's 1st, 2nd, 6th, 16th and 18th.
    const recorded = JSON.parse(hallelujahJeffBuckleyJson) as { data: unknown[] };
    const body = { ...recorded, data: [0, 1, 5, 15, 17].map((i) => recorded.data[i]) };
    const { suggest } = setup({ [HALLELUJAH_JEFF_BUCKLEY]: { body: JSON.stringify(body) } });

    const shown = rows(await (await suggest("hallelujah jeff buckley")).text());

    expect(shown).toHaveLength(5);
    expect(shown.filter((row) => row.album !== null).map((row) => [row.title, row.artist, row.album])).toEqual([
      ["Hallelujah", "Jeff Buckley", "Grace"],
      ["Hallelujah", "Jeff Buckley", "You and I (Expanded Edition)"],
    ]);
  });
});

describe("a picked Suggestion", () => {
  it("makes its song's bop through the paste path", async () => {
    const { suggest, submit, request, settled } = setup({
      ...HEALTHY,
      [BLINDING_LIG]: { body: blindingLigJson },
      "https://api.deezer.com/track/908604612": { body: deezerBlindingLightsJson },
    });
    const [weeknd] = rows(await (await suggest("blinding lig")).text());

    const picked = await submit(weeknd!.link);

    expect(picked.status).toBe(303);
    const bopPage = await (await request(picked.headers.get("Location")!)).text();
    expect(bopPage).toContain('<h1 class="title">Blinding Lights</h1>');
    expect(bopPage).toContain('<p class="artist">The Weeknd</p>');
    await settled();
    await looksEnded();
  });

  it("leads to the same bop as the song's pasted link", async () => {
    const recorded = JSON.parse(neverGonnaJson) as { data: unknown[] };
    const { suggest, submit, settled } = setup({
      ...HEALTHY,
      [NEVER_GONNA]: { body: JSON.stringify({ ...recorded, data: recorded.data.slice(0, 5) }) },
    });
    const fromSpotify = await submit("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC");
    const [rick] = rows(await (await suggest("never gonna give you up")).text());
    expect(rick).toMatchObject({
      link: "https://www.deezer.com/track/14408104",
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
    });

    const picked = await submit(rick!.link);

    expect(picked.headers.get("Location")).toBe(fromSpotify.headers.get("Location"));
    await settled();
    await looksEnded();
  });
});
