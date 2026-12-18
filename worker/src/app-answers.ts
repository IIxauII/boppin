import { countryOrder, musicAppName, MUSIC_APPS_SHOWN, type Country, type MusicAppId } from "@boppin/catalog";
import { bopPagePath, isRealMatch, type Bop } from "@boppin/bop";
import type { PasteInstead, Refusal, RefusalCode, SongRow, SourceMusicAppId } from "@boppin/paste";
import { inReaderOrder } from "@boppin/website";

export interface MusicAppsAnswer {
  readonly shown: number;
  readonly musicApps: readonly { readonly id: MusicAppId; readonly name: string }[];
}

export interface SuggestionsAnswer {
  readonly kind: "words" | "link" | "isrc";
  readonly songs: readonly SongRow[];
}

export interface BopAnswer {
  readonly bop: {
    readonly id: string;
    readonly shortLink: string;
    readonly title: string;
    readonly artist: string;
    readonly album: string | null;
    readonly cover: string | null;
    readonly shown: number;
    readonly musicApps: readonly {
      readonly id: MusicAppId;
      readonly name: string;
      readonly url: string;
      readonly real: boolean;
    }[];
  };
  readonly looking: boolean;
}

export interface RefusalAnswer {
  readonly refusal: {
    readonly code: RefusalCode;
    readonly values: Readonly<Record<string, string>>;
    readonly canRetry: boolean;
    readonly pasteInstead: {
      readonly kind: PasteInstead;
      readonly musicApps: readonly { readonly id: SourceMusicAppId; readonly name: string }[];
    } | null;
  };
}

/** The answers depend on the request's country, which no shared cache keys on. */
export const PRIVATE = { "Cache-Control": "private, no-store" };

const named = <Id extends MusicAppId>(ids: readonly Id[]) => ids.map((id) => ({ id, name: musicAppName(id) }));

export function refusalAnswer(
  refusal: Readonly<Refusal>,
  sourceMusicApps: readonly { readonly id: SourceMusicAppId }[],
  init: { readonly status?: number; readonly headers?: Readonly<Record<string, string>> } = {},
): Response {
  const answer: RefusalAnswer = {
    refusal: {
      code: refusal.code,
      values: refusal.values,
      canRetry: refusal.tryAgain,
      pasteInstead:
        refusal.pasteInstead === null
          ? null
          : { kind: refusal.pasteInstead, musicApps: named(sourceMusicApps.map(({ id }) => id)) },
    },
  };
  return Response.json(answer, { status: init.status ?? refusal.status, headers: { ...init.headers, ...PRIVATE } });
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
