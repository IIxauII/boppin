import { BOP_ANSWER, LIVE_MESSAGE, type BopAnswer, type LiveMessage } from "@boppin/bop";
import { REFUSAL_ANSWER, SUGGESTIONS_ANSWER, type RefusalAnswer, type SongRow } from "@boppin/paste";
import { safeParse, type GenericSchema, type InferOutput } from "valibot";
import type { SentRefusal } from "./refusal-sentence";
import type { SongSearchAnswer } from "./suggestion-rules";

export const MUSIC_APP_NOT_ANSWERING: SentRefusal = {
  code: "musicAppNotAnswering",
  values: {},
  canRetry: true,
  pasteInstead: null,
};

function read<Schema extends GenericSchema>(schema: Schema, body: string): InferOutput<Schema> | null {
  let sent: unknown;
  try {
    sent = JSON.parse(body);
  } catch {
    return null;
  }
  const { success, output } = safeParse(schema, sent);
  return success ? output : null;
}

/** By the body alone, not the status, as another server between here and boppin can answer 200 too. */
function readRefusal(body: string): RefusalAnswer {
  return read(REFUSAL_ANSWER, body) ?? { refusal: MUSIC_APP_NOT_ANSWERING };
}

export function readBop(body: string): BopAnswer | RefusalAnswer {
  return read(BOP_ANSWER, body) ?? readRefusal(body);
}

export interface ReadSuggestions {
  readonly answer: SongSearchAnswer;
  readonly songs: readonly SongRow[];
}

export function readSuggestions(body: string): ReadSuggestions {
  const sent = read(SUGGESTIONS_ANSWER, body);
  if (sent === null) return { answer: readRefusal(body).refusal, songs: [] };
  const { kind, songs } = sent;
  if (kind === "link" || kind === "isrc") return { answer: kind, songs: [] };
  return { answer: songs.length === 0 ? "no songs" : "songs", songs };
}

export function readLiveMessage(message: string): LiveMessage | null {
  return read(LIVE_MESSAGE, message);
}
