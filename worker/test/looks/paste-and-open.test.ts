import { describe, expect, it } from "vitest";
import type { Bop } from "@boppin/bop";
import { LONGEST_PASTE, notALink, Refusal, refused } from "@boppin/paste";
import type { Looks, Opened, Pasted } from "../../src/looks/looks";
import { pasteAndOpen, type BopParts, type PastedBop } from "../../src/looks/paste-and-open";
import { keptContext } from "../helpers";
import { SPOTIFY_LINK } from "../song-links";

const HOST = "boppin.test";

const unasked = (): never => {
  throw new Error("not asked for in this test");
};

const UNASKED_STORE: BopParts["store"] = { open: unasked };

function setup(looks: Partial<Looks>, store = UNASKED_STORE) {
  const { ctx, kept } = keptContext();
  const parts: BopParts = { looks: { paste: unasked, open: unasked, ...looks }, store };
  return { bops: pasteAndOpen(parts, ctx), kept };
}

describe("pasteAndOpen: a paste it refuses", () => {
  it("refuses words with the endpoint's own refusal, asking for no paste", async () => {
    const { bops } = setup({});
    const words = refused("songSearchNeedsScript");
    expect(await bops.paste("never gonna give you up", HOST, words)).toBe(words);
  });

  it.each([
    ["", "emptyPasteBox"],
    [`${SPOTIFY_LINK}?si=`.padEnd(LONGEST_PASTE + 1, "x"), "pasteTooLong"],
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
});

const ID = "Ab3dE9xZ";

const BOP: Bop = {
  recording: {
    id: ID,
    isrc: null,
    title: "Never Gonna Give You Up",
    artist: "Rick Astley",
    album: null,
    durationMs: null,
    artworkUrl: null,
    createdAt: 1,
    checkedAt: 1,
  },
  links: [{ musicApp: "spotify", trackId: "4uLU6hMCjMI75M1A2tKUQC", url: SPOTIFY_LINK, match: "source" }],
};

const pasted = (look: Promise<void> | null = null): Pasted => ({ bop: BOP, cached: false, upstreamCalls: 2, look });

function unrefused(answer: PastedBop | Readonly<Refusal>): PastedBop {
  if (!("bop" in answer)) throw new Error(`refused as ${answer.code}`);
  return answer;
}

describe("pasteAndOpen: a paste", () => {
  it("keeps the paste running from its start, past a caller that gave up, and its look after it", async () => {
    const paste = Promise.withResolvers<Pasted>();
    const look = Promise.withResolvers<void>();
    const { bops, kept } = setup({ paste: () => paste.promise });

    void bops.paste(SPOTIFY_LINK, HOST, notALink());
    await Promise.resolve();
    expect(kept).toHaveLength(1);

    let settled = false;
    void kept[0]!.then(() => (settled = true));
    paste.resolve(pasted(look.promise));
    await scheduler.wait(0);
    expect(settled).toBe(false);
    look.resolve();
    await kept[0];
    expect(settled).toBe(true);
  });

  it("gives the bop with the paste's headers, and says a look runs when it started one or the bop's object knows of another", async () => {
    const asked: string[] = [];
    const store = {
      open: (id: string) => {
        asked.push(id);
        return Promise.resolve({ bop: BOP, looking: true });
      },
    };
    const started = unrefused(
      await setup({ paste: () => Promise.resolve(pasted(Promise.resolve())) }, store).bops.paste(
        SPOTIFY_LINK,
        HOST,
        notALink(),
      ),
    );
    expect(started.bop).toBe(BOP);
    expect(started.headers).toEqual({ "X-Boppin-Cache": "MISS", "X-Boppin-Upstream-Calls": "2" });
    expect(await started.looking()).toBe(true);
    expect(asked).toEqual([]);

    const joined = unrefused(
      await setup({ paste: () => Promise.resolve(pasted()) }, store).bops.paste(SPOTIFY_LINK, HOST, notALink()),
    );
    expect(await joined.looking()).toBe(true);
    expect(asked).toEqual([ID]);
  });
});

const request = (headers: Readonly<Record<string, string>> = {}) => new Request(`https://${HOST}/s/${ID}`, { headers });

function opening(looking = false, look: Promise<void> | null = null) {
  const asked: Array<{ readonly id: string; readonly byPerson: boolean }> = [];
  const open = (id: string, byPerson: boolean): Promise<Opened | null> => {
    asked.push({ id, byPerson });
    return Promise.resolve(id === ID ? { bop: BOP, looking, look } : null);
  };
  return { asked, ...setup({ open }) };
}

describe("pasteAndOpen: an opening", () => {
  it("asks only for a well-formed ID, and refuses any other as noSuchBop", async () => {
    const { bops, asked } = opening();
    for (const id of ["", "nope", "%3Cscript%3E", "Ab3dE9xZ0", "Ab3dE9x-"])
      expect(await bops.open(request(), id)).toMatchObject({ code: "noSuchBop" });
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
