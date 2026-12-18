/**
 * What boppin.de's endpoints and the boppin apps' share: reading a paste, keeping it running past a
 * caller that gave up, opening a bop, and the Refusal either ends in. Each endpoint writes its own kind
 * of answer from these (`src/router.ts` for boppin.de, `src/app-endpoints.ts` for the boppin apps).
 */
import { SHARE_ID_PATTERN, type Bop } from "@boppin/bop";
import { parseLink, Refusal, refused } from "@boppin/paste";
import { isPreviewBot } from "@boppin/website";
import type { BopStore } from "./bop-store";
import { pastedHeaders, pasteRefusal, type Looks, type Pasted } from "./looks";

export interface BopParts {
  looks: Looks;
  store: Pick<BopStore, "open">;
}

export interface PastedBop {
  bop: Bop;
  /** Whether music apps were asked before the answer (`pastedHeaders`). */
  headers: Record<string, string>;
  /** True while any look for the bop runs, not only one this paste started. */
  looking(): Promise<boolean>;
}

export interface OpenedBop {
  bop: Bop;
  /** True while a look for the bop runs, this opening's own or an earlier one. */
  looking: boolean;
}

export interface PasteAndOpen {
  /** `words` is what text that isn't a link is refused with: each endpoint has its own reason. */
  paste(text: string, ownHost: string, words: Refusal): Promise<PastedBop | Refusal>;
  /** A person's opening may start a re-check; a Preview bot's never does. A malformed or unknown ID is `noSuchBop`. */
  open(request: Request, id: string): Promise<OpenedBop | Refusal>;
}

/** One per request: what it starts is kept running by the request's `ctx`. */
export function pasteAndOpen({ looks, store }: BopParts, ctx: ExecutionContext): PasteAndOpen {
  return {
    async paste(text, ownHost, words) {
      try {
        if (parseLink(text, ownHost).kind === "words") return words;
      } catch (error) {
        return pasteRefusal(error);
      }
      const pasting = looks.paste(text, ownHost);
      // Every caller gives up 10 s in (`@boppin/paste/cases/the-wait.json`): the paste carries on without it, so Try again finds the bop.
      ctx.waitUntil(
        pasting.then(
          (pasted) => pasted.look ?? undefined,
          () => undefined,
        ),
      );
      let pasted: Pasted;
      try {
        pasted = await pasting;
      } catch (error) {
        return pasteRefusal(error);
      }
      return {
        bop: pasted.bop,
        headers: pastedHeaders(pasted),
        // Another paste's or opening's look may hold the lock: only the bop's object knows.
        looking: async () => pasted.look !== null || ((await store.open(pasted.bop.recording.id))?.looking ?? false),
      };
    },

    async open(request, id) {
      const opened = SHARE_ID_PATTERN.test(id)
        ? await looks.open(id, !isPreviewBot(request.headers.get("User-Agent")))
        : null;
      if (opened === null) return refused("noSuchBop");
      if (opened.look !== null) ctx.waitUntil(opened.look);
      return { bop: opened.bop, looking: opened.looking };
    },
  };
}
