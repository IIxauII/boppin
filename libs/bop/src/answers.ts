import { MUSIC_APPS_ANSWER, NAMED_MUSIC_APP } from "@boppin/catalog";
import * as v from "valibot";

export const SONG = v.object({
  title: v.string(),
  artist: v.string(),
  album: v.nullish(v.string(), null),
  cover: v.nullish(v.string(), null),
});

const BOP_LINK = v.pipe(v.object({ ...NAMED_MUSIC_APP.entries, url: v.string(), real: v.boolean() }), v.readonly());

export const BOP_ANSWER = v.pipe(
  v.object({
    bop: v.pipe(
      v.object({
        id: v.string(),
        shortLink: v.string(),
        ...SONG.entries,
        shown: MUSIC_APPS_ANSWER.entries.shown,
        musicApps: v.pipe(v.array(BOP_LINK), v.readonly()),
      }),
      v.readonly(),
    ),
    looking: v.boolean(),
  }),
  v.readonly(),
);

export type BopAnswer = v.InferOutput<typeof BOP_ANSWER>;

const LIVE_LINK = v.pipe(v.object({ id: v.string(), url: v.string() }), v.readonly());

/** boppin.de's own pages still get a `LiveMessage`, which has no schema, as it goes when they listen here too. */
export const BOPPIN_APP_LIVE_MESSAGE = v.pipe(
  v.variant("type", [
    v.object({ type: v.picklist(["snapshot", "link"]), links: v.pipe(v.array(LIVE_LINK), v.readonly()) }),
    v.object({ type: v.literal("done") }),
  ]),
  v.readonly(),
);

export type BoppinAppLiveMessage = v.InferOutput<typeof BOPPIN_APP_LIVE_MESSAGE>;
