import { bopStore, type BopStore } from "./bop-store";
import { ISRC_SOURCES, type IsrcSource } from "./isrc-sources";
import type { LocalLookupOptions } from "./lookups";
import { FINDERS, type AnyFinder } from "./real-links";
import { createLooks, type Looks } from "./looks";
import { inProcessSteps, type Steps } from "./look-steps";
import { secretsFor, switchedOn, type NeedsSecrets, type SecretValues } from "./secrets";
import { SOURCE_APPS, type SourceApp } from "./source-apps";

// This module sits in the import cycle between the line and the bop store: nothing in it may run
// when it is loaded, so the full lists are read inside `lookParts`.

export interface LookBase {
  /** The caller's own: this module keeps no clock, so two builds share one only if handed one. */
  now(): number;
  log(entry: Record<string, unknown>): void;
  /** Read by name. `env` unless given. */
  secrets?: object;
  allFinders?: readonly AnyFinder[];
  allIsrcSources?: readonly IsrcSource[];
  allSourceApps?: readonly SourceApp[];
}

export interface LookParts {
  readonly finders: readonly AnyFinder[];
  readonly isrcSources: readonly IsrcSource[];
  readonly sourceApps: readonly SourceApp[];
  /** Built when first called, then kept. */
  store(): BopStore;
  secretsFor(entry: NeedsSecrets): SecretValues;
  inProcessSteps(through: Pick<LocalLookupOptions, "fetcher" | "apple" | "tidal">): Steps;
  /** `sourceApps` is the build's own: the pages name these in what to paste. */
  forRequest(steps: Steps): { looks: Looks; store: BopStore; sourceApps: readonly SourceApp[] };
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
  const sourceApps = switchedOn(secrets, base.allSourceApps ?? SOURCE_APPS);
  // Built on first call, not here: building reads every finder's Apps, and a line counts a failure
  // there as a failed try, so it must happen inside the line's try. One that throws is tried again.
  let built: BopStore | undefined;
  const store = () => (built ??= bopStore({ db: env.DB, bops: env.BOPS, lines: env.LINES, finders, now, log }));
  return {
    finders,
    isrcSources,
    sourceApps,
    store,
    secretsFor: (entry) => secretsFor(secrets, entry),
    inProcessSteps: ({ fetcher, apple, tidal }) => inProcessSteps({ fetcher, log, apple, tidal, finders, isrcSources, sourceApps, lines: env.LINES, env: secrets, store: store() }),
    forRequest: (steps) => ({ looks: createLooks({ steps, store: store(), finders, isrcSources, sourceApps, log }), store: store(), sourceApps }),
  };
}
