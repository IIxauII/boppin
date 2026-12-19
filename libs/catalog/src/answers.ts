import * as v from "valibot";

/** An older page or boppin app reads a newer Worker's answer, so `id` takes a music app it doesn't know. */
export const NAMED_MUSIC_APP = v.pipe(v.object({ id: v.string(), name: v.string() }), v.readonly());

export const MUSIC_APPS_ANSWER = v.pipe(
  v.object({
    shown: v.pipe(v.number(), v.integer()),
    musicApps: v.pipe(v.array(NAMED_MUSIC_APP), v.readonly()),
  }),
  v.readonly(),
);

export type MusicAppsAnswer = v.InferOutput<typeof MUSIC_APPS_ANSWER>;
