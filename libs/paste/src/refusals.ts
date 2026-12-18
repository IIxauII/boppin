import type { Texts } from "@boppin/texts/worker";
import { keysOf } from "./keys-of";

/**
 * What the person who pasted is told to paste instead, after the Refusal's own text. Only the Worker knows which
 * source music apps are switched on, so it names them when it writes the text.
 */
export type PasteInstead = "songLink" | "songLinkOrSong";

interface RefusalKind {
  readonly status: number;
  /** Null when the text says enough: a link to a music app boppin reads, which isn't a song, needs no list of them. */
  readonly pasteInstead: PasteInstead | null;
  readonly tryAgain: boolean;
}

/**
 * Every Refusal, by code. Each code is also the name of its text in libs/texts, which the Worker writes it with, marked
 * there as a refusal so that the texts script writes it into the boppin apps' tables of refusals.
 */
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
  // A failed step that isn't a Refusal: the paste ends in this one.
  lookFailed: { status: 502, pasteInstead: null, tryAgain: true },
  // Only a boppin app's calls end in these: an address or method under /api/ that no endpoint answers,
  // and "Update boppin", for a version that is ended (../../docs/adr/0003-each-endpoint-is-versioned-on-its-own.md).
  noSuchEndpoint: { status: 404, pasteInstead: null, tryAgain: false },
  appTooOld: { status: 410, pasteInstead: null, tryAgain: false },
  // Only a boppin app's Suggestions end in these: the browser's rows answer the same states by status alone, and the
  // landing page writes their texts. Each text already says to paste a link instead.
  songSearchShort: { status: 400, pasteInstead: null, tryAgain: false },
  songSearchLimit: { status: 429, pasteInstead: null, tryAgain: true },
  songSearchDown: { status: 503, pasteInstead: null, tryAgain: true },
} as const satisfies Record<string, RefusalKind>;

export type RefusalCode = keyof typeof REFUSALS;

export const REFUSAL_CODES = keysOf(REFUSALS);

// Named by the code's text, so a code with no text in libs/texts fails the typecheck here.
type NoValues = Readonly<Record<string, never>>;
type ValuesOf<Text> = Text extends (values: infer Values) => string ? Values : NoValues;
export type RefusalValues<Code extends RefusalCode> = ValuesOf<Texts[Code]>;

/** A Refusal as plain data, as it crosses the look's steps. `refused`, where each starts, holds the values to the code's text. */
export interface RefusalFacts {
  readonly code: RefusalCode;
  readonly values: Readonly<Record<string, string>>;
}

/** A Refusal: why a paste ends in no bop, as a code and the values its text needs. Its text is written only where the answer is. */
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

/** `refused("isrcNotFound", { isrc })`; a code whose text needs no values takes none. */
export function refused<Code extends RefusalCode>(
  code: Code,
  ...values: RefusalValues<Code> extends NoValues ? [] : [RefusalValues<Code>]
): Refusal {
  return new Refusal({ code, values: values[0] ?? {} });
}
