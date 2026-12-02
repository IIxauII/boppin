export type PasteErrorCode =
  | "empty"
  | "not_a_link"
  | "unsupported_service"
  | "unsupported_type"
  | "not_found"
  | "too_many"
  | "source_unavailable";

const STATUS: Record<PasteErrorCode, number> = {
  empty: 400,
  not_a_link: 400,
  unsupported_service: 422,
  unsupported_type: 422,
  not_found: 404,
  too_many: 429,
  source_unavailable: 502,
};

/**
 * What the visitor is told to paste instead, after the message. Only a page knows which source apps
 * are switched on, so the page words it (`withPasteInstead`, `src/paste-instead.ts`).
 */
export type PasteInstead = "song-link" | "song-link-or-song";

/** An error whose message is written for the person who pasted the link. */
export class PasteError extends Error {
  readonly code: PasteErrorCode;
  readonly status: number;
  readonly pasteInstead: PasteInstead | null;

  constructor(code: PasteErrorCode, message: string, pasteInstead: PasteInstead | null = null) {
    super(message);
    this.name = "PasteError";
    this.code = code;
    this.status = STATUS[code];
    this.pasteInstead = pasteInstead;
  }
}

/** Names no App: which services boppin asks behind a paste is its own business, not the visitor's. */
export function musicServiceNotAnswering(): PasteError {
  return new PasteError("source_unavailable", "A music service isn't answering right now. Try again in a minute.");
}
