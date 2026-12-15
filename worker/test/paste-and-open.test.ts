import { describe, expect, it } from "vitest";
import type { Bop } from "@boppin/bop";
import { notALink, Refusal, refused } from "@boppin/paste";
import type { Looks, Opened, Pasted } from "../src/looks";
import { pasteAndOpen, type BopParts } from "../src/paste-and-open";

const ID = "Ab3dE9xZ";
const HOST = "boppin.test";
const SPOTIFY_LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
const BOP: Bop = {
  recording: { id: ID, isrc: null, title: "Never Gonna Give You Up", artist: "Rick Astley", album: null, durationMs: null, artworkUrl: null, createdAt: 1, checkedAt: 1 },
  links: [{ musicApp: "spotify", trackId: "4uLU6hMCjMI75M1A2tKUQC", url: SPOTIFY_LINK, match: "source" }],
};

const unasked = (): never => {
  throw new Error("not asked for in this test");
};

/** `kept` is what the request was asked to keep running after its answer. */
function setup(looks: Partial<Looks>, store: BopParts["store"] = { open: unasked }) {
  const kept: Promise<unknown>[] = [];
  const ctx = { waitUntil: (promise: Promise<unknown>) => void kept.push(promise), passThroughOnException: () => {}, props: {} } as unknown as ExecutionContext;
  const parts: BopParts = { looks: { paste: unasked, open: unasked, ...looks }, store };
  return { bops: pasteAndOpen(parts, ctx), kept };
}

const pasted = (look: Promise<void> | null = null): Pasted => ({ bop: BOP, cached: false, upstreamCalls: 2, look });

const request = (headers: Record<string, string> = {}) => new Request(`https://${HOST}/s/${ID}`, { headers });

describe("pasteAndOpen: a paste", () => {
  it("refuses words with the endpoint's own refusal, asking for no paste", async () => {
    const { bops } = setup({});
    const words = refused("songSearchNeedsScript");
    expect(await bops.paste("never gonna give you up", HOST, words)).toBe(words);
  });

  it.each([
    ["", "emptyPasteBox"],
    [`${SPOTIFY_LINK}?si=`.padEnd(2049, "x"), "pasteTooLong"],
    ["https://example.com/song", "unknownSite"],
  ])("refuses %j as the link reader does (%s), asking for no paste", async (text, code) => {
    const { bops } = setup({});
    expect(await bops.paste(text, HOST, notALink())).toMatchObject({ code });
  });

  it("ends in the paste's Refusal, or in lookFailed for any other failure", async () => {
    const refusing = setup({ paste: () => Promise.reject(refused("songNotFound")) });
    expect(await refusing.bops.paste(SPOTIFY_LINK, HOST, notALink())).toMatchObject({ code: "songNotFound" });
    const failing = setup({ paste: () => Promise.reject(new Error("D1 is down")) });
    const refusal = await failing.bops.paste(SPOTIFY_LINK, HOST, notALink());
    expect(refusal).toBeInstanceOf(Refusal);
    expect(refusal).toMatchObject({ code: "lookFailed", tryAgain: true });
  });

  it("keeps the paste running from its start, past a caller that gave up, and its look after it", async () => {
    let answer: (pasted: Pasted) => void = () => {};
    let lookDone: () => void = () => {};
    const look = new Promise<void>((resolve) => (lookDone = resolve));
    const { bops, kept } = setup({ paste: () => new Promise<Pasted>((resolve) => (answer = resolve)) });

    void bops.paste(SPOTIFY_LINK, HOST, notALink());
    await Promise.resolve();
    expect(kept).toHaveLength(1);

    let settled = false;
    void kept[0]!.then(() => (settled = true));
    answer(pasted(look));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(settled).toBe(false);
    lookDone();
    await kept[0];
    expect(settled).toBe(true);
  });

  it("gives the bop with the paste's headers, and says a look runs when it started one or the bop's object knows of another", async () => {
    const asked: string[] = [];
    const store = { open: async (id: string) => (asked.push(id), { bop: BOP, looking: true }) };
    const started = await setup({ paste: async () => pasted(Promise.resolve()) }, store).bops.paste(SPOTIFY_LINK, HOST, notALink());
    if (started instanceof Refusal) throw started;
    expect(started.bop).toBe(BOP);
    expect(started.headers).toEqual({ "X-Boppin-Cache": "MISS", "X-Boppin-Upstream-Calls": "2" });
    expect(await started.looking()).toBe(true);
    expect(asked).toEqual([]);

    const joined = await setup({ paste: async () => pasted() }, store).bops.paste(SPOTIFY_LINK, HOST, notALink());
    if (joined instanceof Refusal) throw joined;
    expect(await joined.looking()).toBe(true);
    expect(asked).toEqual([ID]);
  });
});

describe("pasteAndOpen: an opening", () => {
  function opening(looking = false, look: Promise<void> | null = null) {
    const asked: Array<{ id: string; byPerson: boolean }> = [];
    const open = async (id: string, byPerson: boolean): Promise<Opened | null> => (asked.push({ id, byPerson }), id === ID ? { bop: BOP, looking, look } : null);
    return { asked, ...setup({ open }) };
  }

  it("asks only for a well-formed ID, and refuses any other as noSuchBop", async () => {
    const { bops, asked } = opening();
    for (const id of ["", "nope", "%3Cscript%3E", "Ab3dE9xZ0", "Ab3dE9x-"]) expect(await bops.open(request(), id)).toMatchObject({ code: "noSuchBop" });
    expect(asked).toEqual([]);
    expect(await bops.open(request(), "AAAAAAAA")).toMatchObject({ code: "noSuchBop" });
    expect(await bops.open(request(), ID)).toEqual({ bop: BOP, looking: false });
    expect(asked.map((one) => one.id)).toEqual(["AAAAAAAA", ID]);
  });

  it("opens the bop as a person's opening, and a Preview bot's as not", async () => {
    const { bops, asked } = opening();
    await bops.open(request(), ID);
    await bops.open(request({ "User-Agent": "Slackbot-LinkExpanding 1.0" }), ID);
    expect(asked.map((one) => one.byPerson)).toEqual([true, false]);
  });

  it("keeps the look an opening started running", async () => {
    const look = Promise.resolve();
    const { bops, kept } = opening(true, look);
    expect(await bops.open(request(), ID)).toEqual({ bop: BOP, looking: true });
    expect(kept).toEqual([look]);
  });

  it("passes on a bop store that fails, for the router's 500", async () => {
    const broken = new Error("D1 is down");
    const { bops } = setup({ open: () => Promise.reject(broken) });
    await expect(bops.open(request(), ID)).rejects.toBe(broken);
  });
});
