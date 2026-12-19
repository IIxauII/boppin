import { bopStore, type BopStore } from "../bops/bop-store";
import type { Log } from "../lib/log";
import type { LineParts } from "../lines/line";
import { ISRC_SOURCES, type IsrcSource } from "../isrc-sources/isrc-sources";
import type { LocalLookupOptions } from "../look-steps/lookups";
import { FINDERS } from "../finders/real-links";
import type { AnyFinder } from "../music-apps/finder-types";
import { createLooks, type Looks } from "./looks";
import { inProcessSteps, type Steps } from "../look-steps/look-steps";
import { secretsFor, switchedOn } from "../lib/secrets";
import { SOURCE_MUSIC_APPS, type SourceMusicApp } from "../music-apps/source-music-apps";

export interface LookBase {
  readonly now: () => number;
  readonly log: Log;
  readonly secrets?: object | undefined;
  readonly allFinders?: readonly AnyFinder[] | undefined;
  readonly allIsrcSources?: readonly IsrcSource[] | undefined;
  readonly allSourceMusicApps?: readonly SourceMusicApp[] | undefined;
  readonly isrcWaitMs?: number | undefined;
}

export interface LookParts extends LineParts {
  readonly sourceMusicApps: readonly SourceMusicApp[];
  readonly store: () => BopStore;
  readonly inProcessSteps: (through: Pick<LocalLookupOptions, "fetcher" | "apple" | "tidal">) => Steps;
  readonly forRequest: (steps: Steps) => {
    readonly looks: Looks;
    readonly store: BopStore;
    readonly sourceMusicApps: readonly SourceMusicApp[];
  };
}

/** Secrets are read from `env` too, so a cut-down one would switch off every entry that names a secret. */
export function lookParts(env: Env, base: LookBase): LookParts {
  const { now, log, secrets = env } = base;
  const finders = switchedOn(secrets, base.allFinders ?? FINDERS);
  const isrcSources = switchedOn(secrets, base.allIsrcSources ?? ISRC_SOURCES);
  const sourceMusicApps = switchedOn(secrets, base.allSourceMusicApps ?? SOURCE_MUSIC_APPS);
  // Built on first call, not here: building reads every finder's music apps, and a failure there has to happen inside
  // the line's `try` to count as a failed try.
  let built: BopStore | undefined;
  const store = () => (built ??= bopStore({ db: env.DB, bops: env.BOPS, lines: env.LINES, finders, now, log }));
  return {
    finders,
    isrcSources,
    sourceMusicApps,
    store,
    secretsFor: (entry) => secretsFor(secrets, entry),
    inProcessSteps: ({ fetcher, apple, tidal }) =>
      inProcessSteps({
        fetcher,
        log,
        apple,
        tidal,
        finders,
        isrcSources,
        sourceMusicApps,
        lines: env.LINES,
        env: secrets,
        store: store(),
      }),
    forRequest: (steps) => ({
      looks: createLooks({
        steps,
        store: store(),
        finders,
        isrcSources,
        sourceMusicApps,
        isrcWaitMs: base.isrcWaitMs,
        log,
      }),
      store: store(),
      sourceMusicApps,
    }),
  };
}
