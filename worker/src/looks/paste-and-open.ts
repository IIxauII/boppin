import { SHARE_ID_PATTERN, type Bop } from "@boppin/bop";
import { parseLink, refused, type Refusal } from "@boppin/paste";
import { isPreviewBot } from "@boppin/website";
import type { BopStore } from "../bops/bop-store";
import { pastedHeaders, pasteRefusal, type Looks, type Pasted } from "./looks";

export interface BopParts {
  readonly looks: Looks;
  readonly store: Pick<BopStore, "open">;
}

export interface PastedBop {
  readonly bop: Bop;
  readonly headers: Readonly<Record<string, string>>;
  readonly looking: () => Promise<boolean>;
}

export interface OpenedBop {
  readonly bop: Bop;
  readonly looking: boolean;
}

export interface PasteAndOpen {
  readonly paste: (text: string, ownHost: string, words: Readonly<Refusal>) => Promise<PastedBop | Refusal>;
  readonly open: (request: Request, id: string) => Promise<OpenedBop | Refusal>;
}

export function pasteAndOpen({ looks, store }: BopParts, ctx: ExecutionContext): PasteAndOpen {
  return {
    async paste(text, ownHost, words) {
      try {
        if (parseLink(text, ownHost).kind === "words") return words;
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
