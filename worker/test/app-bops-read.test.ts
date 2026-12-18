import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { BopAnswer } from "../src/app-endpoints";
import { resetBops, storedTables, testStart } from "./bops";
import itunesSearchJson from "./fixtures/itunes-search.json?raw";
import { HEALTHY, holding, recordedFetcher, storelessRouter, testRouter } from "./helpers";
import { linesDrained } from "./lines";
import { expectSavedAnswer } from "./saved-answers";
import { SPOTIFY_LINK, APPLE_LINK } from "./song-links";
import { ORIGIN, SAVED_ID, readRequest, setup, save, linkOf } from "./app-bops-requests";

beforeEach(resetBops);

const savedRead = (name: string) => `../libs/bop/answers/saved/v1/bops/read/${name}.json`;

const READ_REQUEST = `GET /api/v1/bops/${SAVED_ID}`;

describe("GET /api/v1/bops/<id>", () => {
  it("answers a known bop as making it does, asking no music app, with no look running", async () => {
    const fake = recordedFetcher(HEALTHY);
    const { post, read, settled } = setup(fake.fetch);
    const { bop } = await (await post(SPOTIFY_LINK)).json<BopAnswer>();
    await settled();
    await linesDrained();
    const made = await (await post(SPOTIFY_LINK)).json<BopAnswer>();
    const asked = fake.calls.length;

    const response = await read(bop.id);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/u);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.clone().json()).toEqual(made);
    expect(made.looking).toBe(false);
    expect(fake.calls).toHaveLength(asked);
    await save(savedRead("known-bop"), response, bop.id, READ_REQUEST);
  });

  it("only a GET, as a read starts a re-check", async () => {
    const router = testRouter(recordedFetcher(HEALTHY).fetch);
    for (const method of ["POST", "HEAD"]) {
      const response = await router.fetch(
        new Request(`${ORIGIN}/api/v1/bops/${SAVED_ID}`, { method }),
        env,
        createExecutionContext(),
      );
      expect(response.status, method).toBe(405);
      expect(response.headers.get("Allow"), method).toBe("GET");
    }
  });
});

describe("a read of a due bop", () => {
  it("starts a re-check of a due bop, as opening its bop page does, and not for a Preview bot", async () => {
    let clock = testStart();
    let itunes = JSON.stringify({ resultCount: 0, results: [] });
    const fake = recordedFetcher({ ...HEALTHY, "https://itunes.apple.com/search": () => ({ body: itunes }) });
    const { post, read, settled } = setup(fake.fetch, { now: () => clock });
    const { bop } = await (await post(SPOTIFY_LINK)).json<BopAnswer>();
    await settled();
    await linesDrained();
    itunes = itunesSearchJson;
    clock += 25 * 60 * 60 * 1000;
    const asked = fake.calls.length;

    const byBot = await (await read(bop.id, { "User-Agent": "WhatsApp/2.23.20.0 A" })).json<BopAnswer>();
    expect(byBot.looking).toBe(false);
    await settled();
    expect(fake.calls).toHaveLength(asked);

    const response = await read(bop.id, { "User-Agent": "boppin-ios" });
    const answer = await response.clone().json<BopAnswer>();
    expect(answer.looking).toBe(true);
    expect(linkOf(answer, "apple")?.real).toBe(false);
    await save(savedRead("starts-recheck"), response, bop.id, READ_REQUEST);
    await settled();
    expect(fake.calls.slice(asked)).toEqual([expect.stringContaining("https://itunes.apple.com/search")]);

    const after = await (await read(bop.id)).json<BopAnswer>();
    expect(after.looking).toBe(false);
    expect(linkOf(after, "apple")).toEqual({ id: "apple", name: "Apple Music", url: APPLE_LINK, real: true });
  });
});

describe("a read while a re-check runs", () => {
  it("starts no second re-check: a read while one runs says a look is running and asks no music app", async () => {
    let clock = testStart();
    const fake = recordedFetcher({
      ...HEALTHY,
      "https://itunes.apple.com/search": { body: JSON.stringify({ resultCount: 0, results: [] }) },
    });
    let appleAnswers: Promise<void> = Promise.resolve();
    const fetch = holding("https://itunes.apple.com/", () => appleAnswers, fake.fetch);
    const { post, read, settled } = setup(fetch, { now: () => clock });
    const { bop } = await (await post(SPOTIFY_LINK)).json<BopAnswer>();
    await settled();
    await linesDrained();
    clock += 25 * 60 * 60 * 1000;
    const recheck = Promise.withResolvers<void>();
    appleAnswers = recheck.promise;
    const asked = fake.calls.length;

    expect((await (await read(bop.id)).json<BopAnswer>()).looking).toBe(true);
    expect((await (await read(bop.id)).json<BopAnswer>()).looking).toBe(true);
    recheck.resolve();
    await settled();
    expect(fake.calls.slice(asked)).toEqual([expect.stringContaining("https://itunes.apple.com/search")]);
  });
});

describe("a read that gets no bop", () => {
  it("refuses a missing bop, and an ID that isn't a share ID, as noSuchBop, and leaves no bop behind", async () => {
    const fake = recordedFetcher({});
    const { read } = setup(fake.fetch);
    for (const id of ["AAAAAAAA", "nope"]) {
      const response = await read(id);
      expect(response.status, id).toBe(404);
      expect(response.headers.get("Content-Type"), id).toMatch(/^application\/json/u);
      expect(response.headers.get("Cache-Control"), id).toBe("private, no-store");
      expect(await response.clone().json(), id).toMatchObject({
        refusal: { code: "noSuchBop", values: {}, canRetry: false },
      });
    }
    await expectSavedAnswer(savedRead("no-such-bop"), {
      request: "GET /api/v1/bops/AAAAAAAA",
      response: await read("AAAAAAAA"),
    });
    expect(fake.calls).toEqual([]);
    expect(await storedTables("AAAAAAAA")).toEqual([]);
  });

  it("answers a store that fails as a refusal worth trying again, not boppin.de's error page", async () => {
    const response = await storelessRouter().fetch(readRequest(SAVED_ID), env, createExecutionContext());
    expect(response.status).toBe(502);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/u);
    expect(await response.json()).toEqual({
      refusal: { code: "lookFailed", values: {}, canRetry: true, pasteInstead: null },
    });
  });
});
