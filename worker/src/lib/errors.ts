import { musicAppName, type MusicAppId } from "@boppin/catalog";
import { refused, type Refusal } from "@boppin/paste";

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
 * A queued finder's music app refused the call for a reason that isn't the song's, such as a spent quota.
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
 * The music app says its own budget for the day is spent, while its line's count still allows the call:
 * the line takes it as no call made and asks the finder's `whenBudgetSpent` in the same turn.
 */
export class BudgetSpent extends NotAnswered {
  constructor(message: string) {
    super(message);
    this.name = "BudgetSpent";
  }
}

/** A music app answered with a rate limit; the caller should fall back, not fail. */
export class ThrottledError extends Error {
  readonly retryAfterSeconds: number;

  constructor(musicApp: string, status: number, retryAfterSeconds: number) {
    super(`${musicApp} throttled the request (${status})`);
    this.name = "ThrottledError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Names no music app: which music apps boppin asks behind a paste is its own business, not the reader's. */
export function musicAppNotAnswering(): Refusal {
  return refused("musicAppNotAnswering");
}

export function noSongAt(musicApp: MusicAppId): Refusal {
  return refused("musicAppHasNoSong", { musicApp: musicAppName(musicApp) });
}
