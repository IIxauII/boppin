import { SONG } from "@boppin/bop";
import { NAMED_MUSIC_APP } from "@boppin/catalog";
import * as v from "valibot";

export const TEXT_REQUEST = v.pipe(v.object({ text: v.string() }), v.readonly());

const SONG_ROW = v.pipe(v.object({ ...SONG.entries, link: v.string() }), v.readonly());

export type SongRow = v.InferOutput<typeof SONG_ROW>;

/** An older page or boppin app reads a newer Worker's answer, so `kind` takes one it doesn't know. */
export const SUGGESTIONS_ANSWER = v.pipe(
  v.object({ kind: v.string(), songs: v.pipe(v.array(SONG_ROW), v.readonly()) }),
  v.readonly(),
);

export type SuggestionsAnswer = v.InferOutput<typeof SUGGESTIONS_ANSWER>;

/** An older page or boppin app shows its generic text for a `code` it doesn't know, and no hint for such a `kind`. */
export const REFUSAL_ANSWER = v.pipe(
  v.object({
    refusal: v.pipe(
      v.object({
        code: v.string(),
        values: v.pipe(v.record(v.string(), v.string()), v.readonly()),
        canRetry: v.boolean(),
        pasteInstead: v.nullable(
          v.pipe(
            v.object({
              kind: v.string(),
              musicApps: v.pipe(v.array(NAMED_MUSIC_APP), v.readonly()),
            }),
            v.readonly(),
          ),
        ),
      }),
      v.readonly(),
    ),
  }),
  v.readonly(),
);

export type RefusalAnswer = v.InferOutput<typeof REFUSAL_ANSWER>;
