// What the endpoints the boppin apps call answer with, a Refusal included (`src/app-endpoints.ts`).
import { countryOrder, musicAppName, MUSIC_APPS_SHOWN, type Country, type MusicAppId } from "@boppin/catalog";
import { bopPagePath, isRealMatch, type Bop } from "@boppin/bop";
import type { PasteInstead, Refusal, RefusalCode, SongRow, SourceMusicAppId } from "@boppin/paste";
import { inReaderOrder } from "@boppin/website";

export interface MusicAppsAnswer {
  /** How many of `musicApps` come before More apps. */
  readonly shown: number;
  readonly musicApps: readonly { readonly id: MusicAppId; readonly name: string }[];
}

export interface SuggestionsAnswer {
  /** Words get songs. A link or an ISRC gets none: the boppin app shows its "Bop this link" row. */
  readonly kind: "words" | "link" | "isrc";
  /** Up to five, in Deezer's order. A picked one's `link` is the text the boppin app pastes. */
  readonly songs: readonly SongRow[];
}

/** Everything a bop page shows, so the boppin app holds no Catalog. */
export interface BopAnswer {
  readonly bop: {
    readonly id: string;
    /** The Receiver's address: never with the Maker's `?made=1`. */
    readonly shortLink: string;
    readonly title: string;
    readonly artist: string;
    readonly album: string | null;
    readonly cover: string | null;
    /** How many of `musicApps` come before More apps. */
    readonly shown: number;
    /** In the Worker's order for the request's country. Only a `real` link is Auto-opened. */
    readonly musicApps: readonly {
      readonly id: MusicAppId;
      readonly name: string;
      readonly url: string;
      readonly real: boolean;
    }[];
  };
  /** True while any look for the bop runs, not only one this call started: the boppin app listens for Live links then. */
  readonly looking: boolean;
}

/**
 * How every app endpoint refuses. No text and no language: the boppin app holds the texts, picks one
 * by `code` and fills in `values`, and shows one generic text for a code it doesn't know.
 */
export interface RefusalAnswer {
  readonly refusal: {
    readonly code: RefusalCode;
    readonly values: Readonly<Record<string, string>>;
    readonly canRetry: boolean;
    /**
     * What the Paste box says to paste instead, after the Refusal's own text, naming the switched-on
     * source music apps; null when the text says enough. The share entry leaves it out.
     */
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

/** No Saved music app: it never leaves the device, so the boppin app moves it to the front itself (`@boppin/catalog/cases/`). */
export function musicApps(country: Country | null): MusicAppsAnswer {
  return { shown: MUSIC_APPS_SHOWN, musicApps: named(countryOrder(country)) };
}

/** The bop page's order with no Saved music app, for the same reason as `musicApps`. */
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
