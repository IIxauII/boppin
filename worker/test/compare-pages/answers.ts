// Run by `mise run //tools:compare-pages` alone, once in each version, and goes with it in the last ticket of the move
// to Hono 5 (#505).
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterAll, beforeEach, it } from "vitest";
import type { Recording } from "@boppin/bop";
import { looksEnded, resetBops, storeRows, testBopStore } from "../bops";
import { APPLE, DEEZER, RICK, SPOTIFY } from "../bops/bop-store-setup";
import deezerNotFoundJson from "../fixtures/deezer-notfound.json?raw";
import { HEALTHY, recordedFetcher, storelessRouter, testRouter } from "../helpers";
import { ASKS, ID, NO_SUCH_SONG, type Ask, type StoredBop } from "./requests";

interface Answer {
  readonly name: string;
  readonly url: string;
  readonly status: number;
  readonly headers: ReadonlyArray<readonly [string, string]>;
  readonly body: string;
}

declare module "vitest" {
  interface TaskMeta {
    answer?: Answer;
  }
}

const ORIGIN = "https://boppin.test";
const ROUTES = {
  ...HEALTHY,
  [NO_SUCH_SONG.replace("www.deezer.com", "api.deezer.com")]: { body: deezerNotFoundJson },
};

const SONGS: Readonly<Record<StoredBop, Partial<Recording>>> = {
  song: {},
  "song without a cover, album or artist": { artworkUrl: null, album: null, artist: "" },
  "song with a long title": {
    title: "A very long title that has to wrap over more than one line on a phone <b>&\"'",
    artist: "Donaudampfschifffahrtsgesellschaftskapitän & Friends",
    album: "An album with a long name (Deluxe Edition) [Remastered]",
  },
};

beforeEach(resetBops);
afterAll(() => looksEnded());

async function store({ bop, looking }: Ask): Promise<void> {
  if (bop === undefined) return;
  const now = Date.now();
  const recording = { id: ID, ...RICK, createdAt: now, checkedAt: now, ...SONGS[bop] };
  await storeRows(recording, [SPOTIFY, DEEZER, APPLE]);
  if (looking === true) await testBopStore(() => Date.now()).startLook(ID);
}

function requestOf({ path, headers = {}, form }: Ask): Request {
  const url = new URL(path, ORIGIN);
  const cf = { country: "DE" };
  if (form === undefined) return new Request(url, { headers, redirect: "manual", cf });
  return new Request(url, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form).toString(),
    redirect: "manual",
    cf,
  });
}

const withoutNewId = (text: string) => text.replaceAll(/\/s\/[0-9A-Za-z]{8}\?made=1/gu, `/s/${ID}?made=1`);

async function answerTo(ask: Ask): Promise<Answer> {
  await store(ask);
  const router = ask.storeDown === true ? storelessRouter() : testRouter(recordedFetcher(ROUTES).fetch);
  const request = requestOf(ask);
  const ctx = createExecutionContext();
  const response = await router.fetch(request, env, ctx);
  const body = await response.text();
  await waitOnExecutionContext(ctx);
  return {
    name: ask.name,
    url: request.url,
    status: response.status,
    headers: [...response.headers].map(([name, value]: readonly [string, string]) => [name, withoutNewId(value)]),
    body: ask.form === undefined ? body : withoutNewId(body),
  };
}

// oxlint-disable-next-line vitest/expect-expect, typescript/prefer-readonly-parameter-types -- it only asks, and leaves the answer in the test's own meta for ../tools/compare-pages to judge.
it.for(ASKS)("$name", async (ask, { task }) => {
  task.meta.answer = await answerTo(ask);
});
