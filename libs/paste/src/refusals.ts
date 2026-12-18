import type { Texts } from "@boppin/texts/worker";
import { keysOf } from "./keys-of";

export type PasteInstead = "songLink" | "songLinkOrSong";

interface RefusalKind {
  readonly status: number;
  readonly pasteInstead: PasteInstead | null;
  readonly tryAgain: boolean;
}

/** A boppin app knows a code only if its text in `libs/texts` names that app and is marked as a refusal. */
const REFUSALS = {
  emptyPasteBox: { status: 400, pasteInstead: "songLinkOrSong", tryAgain: false },
  pasteTooLong: { status: 400, pasteInstead: "songLink", tryAgain: false },
  notALink: { status: 400, pasteInstead: "songLink", tryAgain: false },
  songSearchNeedsScript: { status: 400, pasteInstead: "songLink", tryAgain: false },
  boppinLinkNotABop: { status: 400, pasteInstead: "songLink", tryAgain: false },
  notASongLink: { status: 400, pasteInstead: null, tryAgain: false },
  unknownSite: { status: 422, pasteInstead: "songLink", tryAgain: false },
  notASourceMusicApp: { status: 422, pasteInstead: "songLink", tryAgain: false },
  notASong: { status: 422, pasteInstead: null, tryAgain: false },
  noSuchBop: { status: 404, pasteInstead: "songLink", tryAgain: false },
  musicAppShortLinkNotASong: { status: 404, pasteInstead: "songLink", tryAgain: false },
  musicAppHasNoSong: { status: 404, pasteInstead: null, tryAgain: false },
  isrcNotFound: { status: 404, pasteInstead: "songLink", tryAgain: false },
  songNotFound: { status: 404, pasteInstead: null, tryAgain: false },
  musicAppNotAnswering: { status: 502, pasteInstead: null, tryAgain: true },
  lookFailed: { status: 502, pasteInstead: null, tryAgain: true },
  pasteLimit: { status: 429, pasteInstead: null, tryAgain: true },
  noSuchEndpoint: { status: 404, pasteInstead: null, tryAgain: false },
  appTooOld: { status: 410, pasteInstead: null, tryAgain: false },
  songSearchShort: { status: 400, pasteInstead: null, tryAgain: false },
  songSearchLimit: { status: 429, pasteInstead: null, tryAgain: true },
  songSearchDown: { status: 503, pasteInstead: null, tryAgain: true },
} as const satisfies Record<string, RefusalKind>;

export type RefusalCode = keyof typeof REFUSALS;

export const REFUSAL_CODES = keysOf(REFUSALS);

type NoValues = Readonly<Record<string, never>>;
type ValuesOf<Text> = Text extends (values: infer Values) => string ? Values : NoValues;
export type RefusalValues<Code extends RefusalCode> = ValuesOf<Texts[Code]>;

/** Plain data, because it crosses the RPC between the look's steps. */
export interface RefusalFacts {
  readonly code: RefusalCode;
  readonly values: Readonly<Record<string, string>>;
}

export class Refusal extends Error {
  readonly code: RefusalCode;
  readonly values: Readonly<Record<string, string>>;
  readonly status: number;
  readonly pasteInstead: PasteInstead | null;
  readonly tryAgain: boolean;

  constructor(facts: RefusalFacts) {
    super(facts.code);
    this.name = "Refusal";
    this.code = facts.code;
    this.values = facts.values;
    const kind: RefusalKind = REFUSALS[facts.code];
    this.status = kind.status;
    this.pasteInstead = kind.pasteInstead;
    this.tryAgain = kind.tryAgain;
  }

  get facts(): RefusalFacts {
    return { code: this.code, values: this.values };
  }
}

export function refused<Code extends RefusalCode>(
  code: Code,
  ...values: RefusalValues<Code> extends NoValues ? [] : [RefusalValues<Code>]
): Refusal {
  return new Refusal({ code, values: values[0] ?? {} });
}
