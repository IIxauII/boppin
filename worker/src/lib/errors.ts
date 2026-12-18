import { musicAppName, type MusicAppId } from "@boppin/catalog";
import { refused, type Refusal } from "@boppin/paste";

export { AnsweredError, keyRejected } from "./answered-error";
export { BudgetSpent } from "./budget-spent";
export { NotAnswered } from "./not-answered";
export { ThrottledError } from "./throttled-error";

/** Names no music app: which music apps boppin asks behind a paste is its own business, not the reader's. */
export function musicAppNotAnswering(): Refusal {
  return refused("musicAppNotAnswering");
}

export function noSongAt(musicApp: MusicAppId): Refusal {
  return refused("musicAppHasNoSong", { musicApp: musicAppName(musicApp) });
}

export function asError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}
