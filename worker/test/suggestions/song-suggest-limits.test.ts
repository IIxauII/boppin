import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "../bops";
import blindingLigJson from "../fixtures/deezer-suggest-blinding-lig.json?raw";
import { BLINDING_LIG, BLINDING_LIGHTS, setup, fromNewVisitor, rows } from "./suggestion-rows";

beforeEach(async () => {
  await resetBops();
});

describe("what a suggestion call logs", () => {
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
});

describe("a visitor's limit on suggestion calls", () => {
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
});

describe("suggestions after a Deezer 429", () => {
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
});
