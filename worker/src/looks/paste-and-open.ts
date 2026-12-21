import { SHARE_ID_PATTERN, type Bop } from "@boppin/bop";
import { notALink, parseLink, refused, type Refusal } from "@boppin/paste";
import type { BopStore } from "../bops/bop-store";
import { pasteRefusal, type Looks, type Pasted } from "./looks";

export interface BopParts {
  readonly looks: Looks;
  readonly store: Pick<BopStore, "open">;
}

export interface PastedBop extends Pick<Pasted, "bop" | "cached" | "upstreamCalls"> {
  readonly looking: () => Promise<boolean>;
}

export interface OpenedBop {
  readonly bop: Bop;
  readonly looking: boolean;
}

export interface PasteAndOpen {
  readonly paste: (text: string, ownHost: string) => Promise<PastedBop | Refusal>;
  readonly open: (id: string, byPerson: boolean) => Promise<OpenedBop | Refusal>;
}

export function pasteAndOpen({ looks, store }: BopParts, ctx: Pick<ExecutionContext, "waitUntil">): PasteAndOpen {
  return {
    async paste(text, ownHost) {
      try {
        if (parseLink(text, ownHost).kind === "words") return notALink();
      } catch (error) {
        return pasteRefusal(error);
      }
      const pasting = looks.paste(text, ownHost);
      // Every caller gives up 10 s in: the paste carries on without it, so Try again finds the bop.
      ctx.waitUntil(
        pasting.then(
          (pasted) => pasted.look,
          () => null,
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
        cached: pasted.cached,
        upstreamCalls: pasted.upstreamCalls,
        // Another paste's or opening's look may hold the lock: only the bop's object knows.
        looking: async () => pasted.look !== null || ((await store.open(pasted.bop.recording.id))?.looking ?? false),
      };
    },

    async open(id, byPerson) {
      const opened = SHARE_ID_PATTERN.test(id) ? await looks.open(id, byPerson) : null;
      if (opened === null) return refused("noSuchBop");
      if (opened.look !== null) ctx.waitUntil(opened.look);
      return { bop: opened.bop, looking: opened.looking };
    },
  };
}
