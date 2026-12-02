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
 * are switched on, so the page words it (`withPasteInstead`, `src/ui/paste-instead.ts`).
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

/** A request was answered with a status that isn't an answer. The status is kept for the callers that tell some apart. */
export class AnsweredError extends Error {
  readonly status: number;

  constructor(label: string, status: number) {
    super(`${label} answered ${status}`);
    this.name = "AnsweredError";
    this.status = status;
  }
}

export function keyRejected(error: unknown): error is AnsweredError {
  return error instanceof AnsweredError && (error.status === 401 || error.status === 403);
}

/**
 * A queued finder's App refused the call for a reason that isn't the song's, such as a spent quota.
 * Its line takes it as no call made: the look isn't failed, and the bop is asked about again on its
 * next look.
 */
export class NotAnswered extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotAnswered";
  }
}

/**
 * The App says its own budget for the day is spent, while its line's count still allows the call:
 * the line takes it as no call made and asks the finder's `whenBudgetSpent` in the same turn.
 */
export class BudgetSpent extends NotAnswered {
  constructor(message: string) {
    super(message);
    this.name = "BudgetSpent";
  }
}

/** An App answered with a rate limit; the caller should fall back, not fail. */
export class ThrottledError extends Error {
  readonly retryAfterSeconds: number;

  constructor(app: string, status: number, retryAfterSeconds: number) {
    super(`${app} throttled the request (${status})`);
    this.name = "ThrottledError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Names no App: which services boppin asks behind a paste is its own business, not the visitor's. */
export function musicServiceNotAnswering(): PasteError {
  return new PasteError("source_unavailable", "A music service isn't answering right now. Try again in a minute.");
}
