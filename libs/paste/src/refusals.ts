export type RefusalCode =
  | "empty"
  | "not_a_link"
  | "unsupported_service"
  | "unsupported_type"
  | "not_found"
  | "too_many"
  | "source_unavailable";

const STATUS: Record<RefusalCode, number> = {
  empty: 400,
  not_a_link: 400,
  unsupported_service: 422,
  unsupported_type: 422,
  not_found: 404,
  too_many: 429,
  source_unavailable: 502,
};

/**
 * What the person who pasted is told to paste instead, after the message. Only a page knows which source music apps
 * are switched on, so `withPasteInstead` (`src/paste-instead.ts`) words it with the ones the page hands it.
 */
export type PasteInstead = "song-link" | "song-link-or-song";

/** A refusal: why a paste ends in no bop, its message written for the person who pasted the link. */
export class Refusal extends Error {
  readonly code: RefusalCode;
  readonly status: number;
  readonly pasteInstead: PasteInstead | null;

  constructor(code: RefusalCode, message: string, pasteInstead: PasteInstead | null = null) {
    super(message);
    this.name = "Refusal";
    this.code = code;
    this.status = STATUS[code];
    this.pasteInstead = pasteInstead;
  }
}
