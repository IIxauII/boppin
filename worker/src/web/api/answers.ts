import {
  countryOrder,
  inReaderOrder,
  musicAppName,
  MUSIC_APPS_SHOWN,
  type Country,
  type MusicAppId,
  type MusicAppsAnswer,
} from "@boppin/catalog";
import { bopPagePath, isRealMatch, type Bop, type BopAnswer } from "@boppin/bop";
import { REFUSAL_ANSWER, type Refusal, type SourceMusicAppId } from "@boppin/paste";
import type { GenericSchema, InferOutput } from "valibot";
import { answerText } from "../../lib/answers";

/** The answers depend on the request's country, which no shared cache keys on. */
const PRIVATE = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

const named = <Id extends MusicAppId>(ids: readonly Id[]) => ids.map((id) => ({ id, name: musicAppName(id) }));

interface AnswerInit {
  readonly status?: number;
  readonly headers?: Readonly<Record<string, string>>;
}

export function appAnswer<Schema extends GenericSchema>(
  endpoint: string,
  schema: Schema,
  answer: InferOutput<Schema>,
  { status = 200, headers }: AnswerInit = {},
): Response {
  return new Response(answerText(endpoint, schema, answer), {
    status,
    headers: { "Content-Type": "application/json", ...headers, ...PRIVATE },
  });
}

export function refusalAnswer(
  endpoint: string,
  refusal: Readonly<Refusal>,
  sourceMusicApps: readonly { readonly id: SourceMusicAppId }[],
  init: AnswerInit = {},
): Response {
  const pasteInstead =
    refusal.pasteInstead === null
      ? null
      : { kind: refusal.pasteInstead, musicApps: named(sourceMusicApps.map(({ id }) => id)) };
  return appAnswer(
    endpoint,
    REFUSAL_ANSWER,
    { refusal: { code: refusal.code, values: refusal.values, canRetry: refusal.tryAgain, pasteInstead } },
    { status: refusal.status, ...init },
  );
}

/** The Saved music app never leaves the device, so the boppin app moves it to the front itself. */
export function musicApps(country: Country | null): MusicAppsAnswer {
  return { shown: MUSIC_APPS_SHOWN, musicApps: named(countryOrder(country)) };
}

export function bopAnswer(bop: Bop, looking: boolean, origin: string, country: Country | null): BopAnswer {
  const { recording } = bop;
  const { shown, more } = inReaderOrder(bop.links, { country, savedMusicApp: null });
  return {
    bop: {
      id: recording.id,
      shortLink: `${origin}${bopPagePath(recording.id)}`,
      title: recording.title,
      artist: recording.artist,
      album: recording.album,
      cover: recording.artworkUrl,
      shown: MUSIC_APPS_SHOWN,
      musicApps: [...shown, ...more].map((link) => ({
        id: link.musicApp,
        name: musicAppName(link.musicApp),
        url: link.url,
        real: isRealMatch(link.match),
      })),
    },
    looking,
  };
}
