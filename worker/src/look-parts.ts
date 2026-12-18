import { bopStore, type BopStore } from "./bop-store";
import type { Log } from "./lib/log";
import { ISRC_SOURCES, type IsrcSource } from "./isrc-sources";
import type { LocalLookupOptions } from "./lookups";
import { FINDERS, type AnyFinder } from "./real-links";
import { createLooks, type Looks } from "./looks";
import { inProcessSteps, type Steps } from "./look-steps";
import { secretsFor, switchedOn, type NeedsSecrets, type SecretValues } from "./secrets";
import { SOURCE_MUSIC_APPS, type SourceMusicApp } from "./source-music-apps";

// This module sits in the import cycle between the line and the bop store: nothing in it may run
// when it is loaded, so the full lists are read inside `lookParts`.

export interface LookBase {
  /** The caller's own: this module keeps no clock, so two builds share one only if handed one. */
  readonly now: () => number;
  readonly log: Log;
  /** Read by name. `env` unless given. */
  readonly secrets?: object | undefined;
  readonly allFinders?: readonly AnyFinder[] | undefined;
  readonly allIsrcSources?: readonly IsrcSource[] | undefined;
  readonly allSourceMusicApps?: readonly SourceMusicApp[] | undefined;
  /** How long a paste waits for its ISRC sources. `ISRC_WAIT_MS` unless given. */
  readonly isrcWaitMs?: number | undefined;
}

export interface LookParts {
  readonly finders: readonly AnyFinder[];
  readonly isrcSources: readonly IsrcSource[];
  readonly sourceMusicApps: readonly SourceMusicApp[];
  /** Built when first called, then kept. */
  readonly store: () => BopStore;
  readonly secretsFor: (entry: NeedsSecrets) => SecretValues;
  readonly inProcessSteps: (through: Pick<LocalLookupOptions, "fetcher" | "apple" | "tidal">) => Steps;
  /** `sourceMusicApps` is the build's own: the pages name these in what to paste. */
  readonly forRequest: (steps: Steps) => {
    readonly looks: Looks;
    readonly store: BopStore;
    readonly sourceMusicApps: readonly SourceMusicApp[];
  };
}

/**
 * `env` is the Worker's whole `env`: the store is built over its bindings, and it is also the
 * record secrets are read from unless `base.secrets` is given, so a cut-down one would switch off
 * every entry that names a secret. One record switches all three lists on, and the store, the
 * steps and `forRequest` of one build all go by them.
 */
export function lookParts(env: Env, base: LookBase): LookParts {
  const { now, log, secrets = env } = base;
  const finders = switchedOn(secrets, base.allFinders ?? FINDERS);
  const isrcSources = switchedOn(secrets, base.allIsrcSources ?? ISRC_SOURCES);
  const sourceMusicApps = switchedOn(secrets, base.allSourceMusicApps ?? SOURCE_MUSIC_APPS);
  // Built on first call, not here: building reads every finder's music apps, and a line counts a failure
  // there as a failed try, so it must happen inside the line's try. One that throws is tried again.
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
