import { WorkerEntrypoint } from "cloudflare:workers";
import type { Bop, MusicAppLink } from "@boppin/bop";
import type { ShortRef, TrackRef } from "@boppin/paste";
import type { LookResult, PasteLook, PasteRecorded } from "./bops/bop-store";
import { base, fetcher, itunesGate, tidal } from "./isolate";
import type { IsrcAsk } from "./isrc-sources/isrc-sources";
import { lookParts } from "./looks/look-parts";
import type { Steps } from "./look-steps/look-steps";
import { appleAccess } from "./music-apps/apple/apple";
import * as applePages from "./music-apps/apple/apple-pages";
import type { Candidate, TrackMeta } from "./lib/types";

/**
 * The Worker binds to this entrypoint of itself, so each call is an invocation with its own CPU budget: the free plan
 * allows 10 ms per invocation, and one paste needs four or five upstream requests.
 */
export class LookSteps extends WorkerEntrypoint<Env> implements Steps, applePages.ApplePageCalls {
  private get inProcess(): Steps {
    const appleForInvocation = appleAccess({
      gate: itunesGate,
      pages: applePages.applePagesOverBinding(this.env.STEPS),
      now: base.now,
      log: base.log,
    });
    return lookParts(this.env, base).inProcessSteps({ fetcher, apple: appleForInvocation, tidal });
  }

  // Written out by hand, since RPC exposes only methods declared on the class, and without a check of the caller, since
  // a named entrypoint can't be reached from the internet.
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

  // Both page methods read the page right here, since the binding would loop, and do nothing else, since the search
  // page alone already peaks at the 10 ms CPU limit.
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
