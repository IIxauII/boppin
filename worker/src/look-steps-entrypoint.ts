import { WorkerEntrypoint } from "cloudflare:workers";
import type { Bop, MusicAppLink } from "@boppin/bop";
import type { ShortRef, TrackRef } from "@boppin/paste";
import type { LookResult, PasteLook, PasteRecorded } from "./bop-store";
import { base, fetcher, itunesGate, tidal } from "./isolate";
import type { IsrcAsk } from "./isrc-sources";
import { lookParts } from "./look-parts";
import type { Steps } from "./look-steps";
import { appleAccess } from "./music-apps/apple";
import * as applePages from "./music-apps/apple-pages";
import type { Candidate, TrackMeta } from "./types";

/**
 * The Worker binds to this entrypoint of itself (`STEPS` in wrangler.jsonc), so each call is a
 * separate invocation with its own CPU budget: the free plan allows 10 ms per invocation, and one
 * paste needs four or five upstream requests. Named entrypoints are not reachable from the internet.
 *
 * The methods are written out by hand: RPC exposes only methods declared on the class.
 */
export class LookSteps extends WorkerEntrypoint<Env> implements Steps, applePages.ApplePageCalls {
  private get inProcess(): Steps {
    // Each page a step needs is read in an invocation of its own, through the binding.
    const appleForInvocation = appleAccess({
      gate: itunesGate,
      pages: applePages.applePagesOverBinding(this.env.STEPS),
      now: base.now,
      log: base.log,
    });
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
    return applePages.fetchSearchPage(fetcher, term, storefront);
  }

  appleSongPage(id: string, storefront: string): Promise<Candidate | null> {
    return applePages.fetchSongPage(fetcher, id, storefront);
  }

  recordPaste(look: PasteLook): Promise<PasteRecorded> {
    return this.inProcess.recordPaste(look);
  }

  recordFound(id: string, links: readonly MusicAppLink[]): Promise<void> {
    return this.inProcess.recordFound(id, links);
  }

  recordLook(look: LookResult): Promise<Bop | null> {
    return this.inProcess.recordLook(look);
  }
}
