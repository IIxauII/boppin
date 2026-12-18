import { listDurableObjectIds, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { ISRC_SOURCES, type IsrcSource, type QueuedIsrcSource } from "../src/isrc-sources";
import { log } from "../src/lib/log";
import type { LineBase } from "../src/line";
import { FINDERS, queuedFinders, type AnyFinder, type QueuedFinder } from "../src/real-links";
import { secretsFor, type SecretValues } from "../src/secrets";
import type { MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../src/types";
import { bandcampFetch, forgetBandcamp } from "./bandcamp";
import { forgetMusicBrainz, musicBrainzFetch } from "./musicbrainz";
import { forgetQqMusic, qqMusicFetch } from "./qqmusic";
import { forgetYouTube, youTubeFetch, youTubeSecrets } from "./youtube";

/** Whether a bop in a line is still unanswered, or its answer not yet stored. */
export async function linesWaiting(): Promise<boolean> {
  // Every finder's line by its name, listed or not: a line made while the list was read isn't in it, and the line whose answer queued the bop there can be done before it is looked at.
  const named = queuedFinders(allFinders()).map((finder) => env.LINES.idFromName(finder.name));
  const ids = new Map([...named, ...(await listDurableObjectIds(env.LINES))].map((id) => [id.toString(), id]));
  const waiting = await Promise.all(
    [...ids.values()].map((id) =>
      runInDurableObject(
        env.LINES.get(id),
        async (_, state) =>
          state.storage.sql.exec("SELECT 1 FROM waiting").toArray().length > 0 ||
          (await state.storage.getAlarm()) !== null,
      ),
    ),
  );
  return waiting.includes(true);
}

/** Until every bop in every line has been answered and its answer stored. A call still running when its file ends fails the run in vitest's teardown. */
export async function linesDrained(timeoutMs = 10_000): Promise<void> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (!(await linesWaiting())) return;
    await scheduler.wait(25);
  }
  throw new Error("the lines never drained");
}

/**
 * The tests' lines keep a real finder's gap a tenth as long as boppin.de does, so a test that waits
 * one out waits 0.1 s for MusicBrainz, not 1 s. No shorter: two turns of a line with no gap come
 * 5 to 50 ms apart here, and a gap near that would no longer show whether the line kept it.
 */
const GAPS_SHORTER = 10;

/** The gap the tests' line of a real queued finder runs with: what a test measures the line's spacing against. */
export function lineGapMs(finder: QueuedFinder): number {
  return finder.queued.gapMs / GAPS_SHORTER;
}

function withShortGap(finder: AnyFinder): AnyFinder {
  return "queued" in finder ? { ...finder, queued: { ...finder.queued, gapMs: lineGapMs(finder) } } : finder;
}

const added: AnyFinder[] = [];
const addedSources: IsrcSource[] = [];

function allFinders(): AnyFinder[] {
  return [...FINDERS.map((finder) => withShortGap(finder)), ...added];
}

/**
 * What the tests' lines are built over (`test/worker.ts`), and by default a test's store and
 * `Looks` too, so all of them go by the same lists. The real finders are boppin.de's but for their
 * lines' gaps (`lineGapMs`). Of `workerEnv`'s secrets only `TEST_SECRET` is
 * read: a developer's own keys in `.dev.vars` would otherwise switch real finders on here. A
 * request no queued finder's music app answers is refused, so no test reaches the network.
 */
export function linesBase(workerEnv: object): LineBase {
  return {
    log,
    fetcher: (url) =>
      musicBrainzFetch(url) ??
      qqMusicFetch(url) ??
      bandcampFetch(url) ??
      youTubeFetch(url) ??
      Promise.reject(new Error(`unexpected request in a line: ${url}`)),
    allFinders: allFinders(),
    allIsrcSources: [...ISRC_SOURCES, ...addedSources],
    secrets: { ...secretsFor(workerEnv, { secrets: ["TEST_SECRET"] }), ...youTubeSecrets() },
  };
}

export interface FakeQueuedFinder {
  readonly finder: QueuedFinder;
  /** The details of each `ask`, in order. */
  readonly asked: readonly TrackMeta[];
  /** The details of each call made once the day's budget was spent. */
  readonly askedOverBudget: readonly TrackMeta[];
  readonly secretsGiven: readonly SecretValues[];
}

export type FakeQueuedFinderOptions = Partial<Pick<QueuedFinder, "musicApps" | "canRun" | "secrets">> & {
  readonly queued?: Partial<QueuedFinder["queued"]>;
  readonly answer?: (details: TrackMeta, fetcher: Fetcher) => MusicAppLink[] | Promise<MusicAppLink[]>;
  readonly fallback?: (details: TrackMeta) => MusicAppLink[];
};

/** A queued finder, in the finder list until the next `resetLines`. */
export function addQueuedFinder(name: string, options: FakeQueuedFinderOptions = {}): FakeQueuedFinder {
  const fake = fakeQueuedFinder(name, options);
  added.push(fake.finder);
  return fake;
}

/**
 * A queued finder in no list. It makes no request unless its `answer` does. `fallback` is what it
 * finds once its day's budget is spent; without one it has no `whenBudgetSpent`.
 */
export function fakeQueuedFinder(name: string, options: FakeQueuedFinderOptions = {}): FakeQueuedFinder {
  const asked: TrackMeta[] = [];
  const askedOverBudget: TrackMeta[] = [];
  const secretsGiven: SecretValues[] = [];
  const { fallback } = options;
  const finder: QueuedFinder = {
    name,
    musicApps: options.musicApps ?? ["youtube"],
    secrets: options.secrets ?? [],
    canRun: options.canRun ?? (() => true),
    queued: { gapMs: 0, tries: 1, ...options.queued },
    async ask(details, fetcher, secrets) {
      asked.push(details);
      secretsGiven.push(secrets);
      return (await options.answer?.(details, fetcher)) ?? [];
    },
    ...(fallback === undefined
      ? {}
      : {
          whenBudgetSpent(details: TrackMeta) {
            askedOverBudget.push(details);
            return Promise.try(() => fallback(details));
          },
        }),
  };
  return { finder, asked, askedOverBudget, secretsGiven };
}

/** A queued ISRC source whose call waits in `line`, in the source list until the next `resetLines`. */
export function addQueuedIsrcSource(name: string, line: string, inLine: QueuedIsrcSource["inLine"]): void {
  addedSources.push(fakeQueuedIsrcSource(name, line, inLine));
}

/** A queued ISRC source in no list. It finds no ISRC for a paste; only the line's `askFirst` calls `inLine`. */
export function fakeQueuedIsrcSource(name: string, line: string, inLine: QueuedIsrcSource["inLine"]): QueuedIsrcSource {
  return {
    name,
    kind: "by-name",
    wait: "queued",
    line,
    secrets: [],
    inLine,
    find: () => Promise.resolve({ isrcs: [], links: [], details: {} }),
  };
}

/** Lets the last test's calls finish first: a call still out would answer into this test's lines. */
export async function resetLines(): Promise<void> {
  forgetMusicBrainz({ calls: false });
  forgetQqMusic({ calls: false });
  forgetBandcamp({ calls: false });
  forgetYouTube({ calls: false });
  await linesDrained();
  forgetMusicBrainz({ calls: true });
  forgetQqMusic({ calls: true });
  forgetBandcamp({ calls: true });
  forgetYouTube({ calls: true });
  added.length = 0;
  addedSources.length = 0;
  const ids = await listDurableObjectIds(env.LINES);
  await Promise.all(
    ids.map((id) =>
      runInDurableObject(env.LINES.get(id), async (_, state) => {
        await state.storage.deleteAlarm();
        for (const table of ["waiting", "answered", "spent", "clock"]) state.storage.sql.exec(`DELETE FROM ${table}`);
      }),
    ),
  );
}
