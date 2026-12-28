import { listDurableObjectIds, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { ISRC_SOURCES, type IsrcSource, type QueuedIsrcSource } from "../src/isrc-sources/isrc-sources";
import { log } from "../src/lib/log";
import type { LineTurn } from "../src/lines/line";
import type { LookBase } from "../src/looks/look-parts";
import { FINDERS, queuedFinders } from "../src/finders/real-links";
import type { AnyFinder, QueuedFinder } from "../src/music-apps/finder-types";
import { secretsFor, type SecretValues } from "../src/lib/secrets";
import type { MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../src/lib/types";
import { bandcampFetch, forgetBandcamp } from "./bandcamp";
import { forgetMusicBrainz, musicBrainzFetch } from "./musicbrainz";
import { forgetQqMusic, qqMusicFetch } from "./qqmusic";
import { forgetYouTube, youTubeFetch, youTubeSecrets } from "./youtube";

export async function linesWaiting(): Promise<boolean> {
  // By name too: a line made while the list is read isn't in it, and the line that queued its bop can look done by then.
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

/** A call still running when its file ends fails the run in vitest's teardown. */
export async function linesDrained(timeoutMs = 10_000): Promise<void> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (!(await linesWaiting())) return;
    await scheduler.wait(25);
  }
  throw new Error("the lines never drained");
}

/**
 * Makes MusicBrainz's 1 s gap 0.1 s and no shorter: two turns of a line with no gap come 5 to 50 ms apart here, and a
 * gap near that would no longer show whether the line kept it.
 */
const GAPS_SHORTER = 10;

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

export function linesBase(workerEnv: object): LookBase & Pick<LineTurn, "fetcher"> {
  return {
    now: () => Date.now(),
    log,
    fetcher: (url) =>
      musicBrainzFetch(url) ??
      qqMusicFetch(url) ??
      bandcampFetch(url) ??
      youTubeFetch(url) ??
      Promise.reject(new Error(`unexpected request in a line: ${url}`)),
    allFinders: allFinders(),
    allIsrcSources: [...ISRC_SOURCES, ...addedSources],
    // Only `TEST_SECRET` is read: a developer's own keys in `.dev.vars` would otherwise switch real finders on here.
    secrets: { ...secretsFor(workerEnv, { secrets: ["TEST_SECRET"] }), ...youTubeSecrets() },
  };
}

export interface FakeQueuedFinder {
  readonly finder: QueuedFinder;
  readonly asked: readonly TrackMeta[];
  readonly askedOverBudget: readonly TrackMeta[];
  readonly secretsGiven: readonly SecretValues[];
}

export type FakeQueuedFinderOptions = Partial<Pick<QueuedFinder, "musicApps" | "canRun" | "secrets">> & {
  readonly queued?: Partial<QueuedFinder["queued"]>;
  readonly answer?: (details: TrackMeta, fetcher: Fetcher) => MusicAppLink[] | Promise<MusicAppLink[]>;
  readonly fallback?: (details: TrackMeta) => MusicAppLink[];
};

export function addQueuedFinder(name: string, options: FakeQueuedFinderOptions = {}): FakeQueuedFinder {
  const fake = fakeQueuedFinder(name, options);
  added.push(fake.finder);
  return fake;
}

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

export function addQueuedIsrcSource(name: string, line: string, inLine: QueuedIsrcSource["inLine"]): void {
  addedSources.push(fakeQueuedIsrcSource(name, line, inLine));
}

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

export async function resetLines(): Promise<void> {
  forgetMusicBrainz({ calls: false });
  forgetQqMusic({ calls: false });
  forgetBandcamp({ calls: false });
  forgetYouTube({ calls: false });
  // A call of the last test still out would answer into this test's lines.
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
        for (const table of ["waiting", "answered", "spent", "clock", "cooldown"])
          state.storage.sql.exec(`DELETE FROM ${table}`);
      }),
    ),
  );
}
