import { createExecutionContext, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Recording } from "@boppin/bop";
import type { SongRow } from "@boppin/paste";
import { itunesGate } from "../src/music-apps/apple/itunes";
import { createRouter } from "../src/web/router";
import { listenTo, resetBops, storeRows, testStart } from "./bops";
import { recordedFetcher, testLooksFor, testRouter } from "./helpers";

beforeEach(resetBops);

afterEach(() => {
  vi.restoreAllMocks();
});

const ORIGIN = "https://boppin.test";
const ID = "Ab3dE9xZ";

function loggedErrors(): unknown[] {
  const entries: unknown[] = [];
  vi.spyOn(console, "error").mockImplementation((line: string) => void entries.push(JSON.parse(line)));
  return entries;
}

describe("an answer that doesn't fit its schema", () => {
  it("is still sent, and logged as an error that names the endpoint and the fields and holds no value", async () => {
    const songs = [{ link: "https://music.test/1", title: 4815, artist: "Rick Astley", album: null, cover: false }];
    const router = createRouter({
      looksFor: (workerEnv) =>
        testLooksFor(workerEnv, recordedFetcher({}).fetch, {
          now: testStart,
          log: () => {},
          itunesGate: itunesGate(() => null),
        }),
      suggestFor: () => () => Response.json(songs).json<SongRow[]>(),
      pasteAllowed: () => Promise.resolve(true),
    });
    const errors = loggedErrors();

    const response = await router.fetch(
      new Request(`${ORIGIN}/api/v1/suggestions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"text":"never gonna"}',
      }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ kind: "words", songs });
    expect(errors).toEqual([
      { event: "unfit_answer", endpoint: "/api/v1/suggestions", fields: ["songs.0.title", "songs.0.cover"] },
    ]);
  });
});

const RECORDING: Recording = {
  id: ID,
  isrc: null,
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: null,
  artworkUrl: null,
  createdAt: 0,
  checkedAt: 0,
};

describe("a Live links message that doesn't fit its schema", () => {
  it("is still sent, and logged as an error that names the endpoint and the field and holds no value", async () => {
    const url = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
    await storeRows(RECORDING, [{ musicApp: "spotify", trackId: "1", url, match: "source" }]);
    // A text column takes bytes as they are, and they reach JSON as an empty object.
    await runInDurableObject(env.BOPS.getByName(ID), (_, state) => {
      state.storage.sql.exec("UPDATE link SET url = CAST(url AS BLOB)");
    });
    const errors = loggedErrors();

    const response = await testRouter(recordedFetcher({}).fetch).fetch(
      new Request(`${ORIGIN}/api/v1/bops/${ID}/live`, { headers: { Upgrade: "websocket" } }),
      env,
      createExecutionContext(),
    );
    const live = listenTo(response.webSocket!);
    await live.closed;

    expect(live.messages).toEqual([{ type: "snapshot", links: [{ id: "spotify", url: {} }] }, { type: "done" }]);
    expect(errors).toEqual([{ event: "unfit_answer", endpoint: "/api/v1/bops/<id>/live", fields: ["links.0.url"] }]);
  });
});
