import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { createRouter } from "./router";
export { BopsObject } from "./bop-object";

/**
 * The bops from before the rename, kept only until a migration deletes them (#137). Cloudflare
 * refuses a version that drops an undeleted class (code 10064), and refuses to delete one that the
 * live version still binds (code 10061). So one version exports it unbound, and the next deletes it.
 */
export class BopObject extends DurableObject<Env> {}
import type { PasteLook, PasteRecorded, LookResult } from "./bop-store";
import { Line as LineObject } from "./line";
import type { ShortRef, TrackRef } from "@boppin/paste";
import { log, logError } from "./lib/log";
import * as apple from "./music-apps/apple";
import type { IsrcAsk } from "./isrc-sources";
import { isolateParts } from "./isolate-parts";
import { lookParts, type LookBase } from "./look-parts";
import { bindingSteps, type Steps } from "./look-steps";
import type { Bop, MusicAppLink } from "@boppin/bop";
import type { Candidate, TrackMeta } from "./types";
import { warmUp } from "./warmup";

// A warm-up that stops warming fails silently otherwise: the Worker still starts.
if (!warmUp()) logError({ event: "warmup_failed" });

const now = () => Date.now();
const { itunesGate, watched: fetcher, tidal, routerOptions } = isolateParts({ fetcher: (url, init) => fetch(url, init), now, log, sharedCache: () => caches.default });
// One for the request's store and for every step: `isDue` compares this clock with the time a record step wrote.
const base: LookBase = { now, log };

/** The class the LINES binding names: its calls go through the isolate's watched fetcher, like every other call. */
export class Line extends LineObject {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env, () => ({ log, fetcher }));
  }
}

/**
 * The Worker binds to this entrypoint of itself (`STEPS` in wrangler.jsonc), so each call is a
 * separate invocation with its own CPU budget: the free plan allows 10 ms per invocation, and one
 * paste needs four or five upstream requests. Named entrypoints are not reachable from the internet.
 *
 * The methods are written out by hand: RPC exposes only methods declared on the class.
 */
export class LookSteps extends WorkerEntrypoint<Env> implements Steps, apple.ApplePageCalls {
  private get inProcess(): Steps {
    // Each page a step needs is read in an invocation of its own, through the binding.
    const appleForInvocation = apple.appleAccess({ gate: itunesGate, pages: apple.applePagesOverBinding(this.env.STEPS), now, log });
    return lookParts(this.env, base).inProcessSteps({ fetcher, apple: appleForInvocation, tidal });
  }

  expand(short: ShortRef) {
    return this.inProcess.expand(short);
  }

  isrc(isrc: string) {
    return this.inProcess.isrc(isrc);
  }

  source(track: TrackRef) {
    return this.inProcess.source(track);
  }

  findLinks(finder: string, details: TrackMeta) {
    return this.inProcess.findLinks(finder, details);
  }

  findIsrcs(source: string, ask: IsrcAsk) {
    return this.inProcess.findIsrcs(source, ask);
  }

  // Both page methods read the page right here, never over the binding, which would loop. Nothing
  // else runs in them: the search page alone already peaks at the 10 ms CPU limit.
  appleSearchPage(term: string, storefront: string): Promise<Candidate[]> {
    return apple.fetchSearchPage(fetcher, term, storefront);
  }

  appleSongPage(id: string, storefront: string): Promise<Candidate | null> {
    return apple.fetchSongPage(fetcher, id, storefront);
  }

  recordPaste(look: PasteLook): Promise<PasteRecorded> {
    return this.inProcess.recordPaste(look);
  }

  recordFound(id: string, links: MusicAppLink[]): Promise<void> {
    return this.inProcess.recordFound(id, links);
  }

  recordLook(look: LookResult): Promise<Bop | null> {
    return this.inProcess.recordLook(look);
  }
}

function looksFor(env: Env) {
  return lookParts(env, base).forRequest(bindingSteps(env.STEPS, log));
}

const router = createRouter(routerOptions(looksFor));

export default {
  fetch: (request, env, ctx) => router.fetch(request, env, ctx),
} satisfies ExportedHandler<Env>;
