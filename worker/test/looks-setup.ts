import { env } from "cloudflare:workers";
import { afterAll } from "vitest";
import type { BopStore } from "../src/bop-store";
import type { LogEntry } from "../src/lib/log";
import { SOURCE_MUSIC_APPS, type SourceMusicApp } from "../src/source-music-apps";
import { itunesGate } from "../src/music-apps/apple";
import type { Opened, Pasted } from "../src/looks";
import type { Steps } from "../src/look-steps";
import type { Bop } from "@boppin/bop";
import type { Fetcher } from "../src/types";
import { looksEnded } from "./bops";
import { HEALTHY, recordedFetcher, testLooksFor, type Routes, type TestLooksOptions } from "./helpers";
import { linesDrained } from "./lines";

// A file's last test can leave a look running, and one still running when its file ends fails the run.
afterAll(() => looksEnded());

export const OWN_HOST = "boppin.test";

export const NO_DEEZER_MATCH = JSON.stringify({ data: [], total: 0 });

export const NO_APPLE_MATCH = JSON.stringify({ resultCount: 0, results: [] });

export const OUTCOMES = new Set<unknown>(["made", "joined", "looked", "look_failed", "rechecked", "recheck_failed"]);

export function setup(
  routes: Routes = HEALTHY,
  options: {
    readonly now?: () => number;
    readonly steps?: (inProcess: Steps) => Steps;
    readonly fetcher?: Fetcher;
  } & Pick<TestLooksOptions, "finders" | "sourceMusicApps" | "secrets"> = {},
) {
  const fake = recordedFetcher(routes);
  const logged: LogEntry[] = [];
  const { looks, store } = testLooksFor(env, options.fetcher ?? fake.fetch, {
    now: options.now ?? (() => Date.now()),
    log: (entry) => void logged.push(entry),
    itunesGate: itunesGate(() => null),
    steps: options.steps,
    finders: options.finders,
    sourceMusicApps: options.sourceMusicApps,
    secrets: options.secrets,
  });
  return {
    fake,
    logged,
    store,
    paste: (input: string): Promise<Pasted> => looks.paste(input, OWN_HOST),
    open: (id: string, byPerson = true): Promise<Opened | null> => looks.open(id, byPerson),
  };
}

/** The bop as stored once the look that runs after the answer is done, and the MusicBrainz line has answered. */
export async function afterLook(
  store: BopStore,
  result: { readonly bop: Bop; readonly look: Promise<void> | null },
): Promise<Bop> {
  await result.look;
  await linesDrained();
  return (await store.find({ id: result.bop.recording.id }))!;
}

export function outcomes(logged: readonly LogEntry[]): LogEntry[] {
  return logged.filter((entry) => OUTCOMES.has(entry.event));
}

export function matches(bop: Bop): Record<string, string> {
  return Object.fromEntries(bop.links.map((link) => [link.musicApp, link.match]));
}

/** Today's source music app list, with Spotify's entry replaced by what `entry` makes of it. */
export function sourceMusicAppsWithSpotify(entry: (spotify: SourceMusicApp) => SourceMusicApp): SourceMusicApp[] {
  return SOURCE_MUSIC_APPS.map((musicApp) => (musicApp.id === "spotify" ? entry(musicApp) : musicApp));
}

export const toTidal = (calls: readonly string[]) => calls.filter((url) => url.includes("tidal.com/"));
