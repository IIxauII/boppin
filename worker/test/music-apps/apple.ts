/** Apple Music for the tests of how boppin reaches it: the recorded answers, and the look over them. */
import { appleAccess } from "../../src/music-apps/apple";
import {
  applePagesOverBinding,
  parseSearchPage,
  parseSongPage,
  type ApplePageCalls,
  type ApplePages,
} from "../../src/music-apps/apple-pages";
import { itunesGate, type ItunesGate } from "../../src/music-apps/itunes";
import type { TrackRef } from "@boppin/paste";
import type { Fetcher } from "../../src/types";
import searchHtml from "../fixtures/apple-search.html?raw";
import songHtml from "../fixtures/apple-song.html?raw";
import throttledText from "../fixtures/itunes-429.txt?raw";
import { recordedFetcher, type Routes } from "../helpers";

export const SOURCE = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 214_000,
  artworkUrl: null,
  isrc: null,
};

export const TRACK_URL = "https://music.apple.com/de/album/never-gonna-give-you-up/1559523357?i=1559523359";

export const pasted = (id: string, storefront: string | null): TrackRef & { musicApp: "apple" } => ({
  kind: "track",
  musicApp: "apple",
  id,
  storefront,
  canonical: `https://music.apple.com/song/${id}`,
});

// What Cloudflare's shared egress IP gets from the iTunes API (measured 2026-11-11).
export const THROTTLED = { status: 429, body: throttledText, headers: { "Retry-After": "28" } };

interface AccessOptions {
  readonly gate?: ItunesGate;
  readonly pages?: ApplePages;
  readonly now?: () => number;
}

export function apple(routes: Routes, options: AccessOptions = {}) {
  const fake = recordedFetcher(routes);
  const logged: Array<Record<string, unknown>> = [];
  let calls = 0;
  const count = () => {
    calls++;
  };
  const fetcher: Fetcher = (url, init) => (count(), fake.fetch(url, init));
  const access = appleAccess({
    gate: options.gate ?? itunesGate(() => null),
    pages: options.pages,
    now: options.now ?? (() => 1),
    log: (entry) => void logged.push(entry),
  });
  return { fake, logged, calls: () => calls, look: () => access.forLook(fetcher, count) };
}

export const PAGES_ANSWER = {
  "https://music.apple.com/de/search": { body: searchHtml },
  "https://music.apple.com/de/song/": { body: songHtml },
};

export const itunesCalls = (calls: readonly string[]) =>
  calls.filter((url) => url.startsWith("https://itunes.apple.com/")).length;

export function pagesElsewhere(overrides: Partial<ApplePageCalls> = {}) {
  const asked: string[] = [];
  const binding: ApplePageCalls = {
    appleSearchPage: (term, storefront) => {
      asked.push(`search ${storefront} ${term}`);
      return overrides.appleSearchPage?.(term, storefront) ?? Promise.resolve(parseSearchPage(searchHtml));
    },
    appleSongPage: (id, storefront) => {
      asked.push(`song ${storefront} ${id}`);
      return overrides.appleSongPage?.(id, storefront) ?? Promise.resolve(parseSongPage(songHtml, id, storefront));
    },
  };
  return { pages: applePagesOverBinding(binding), asked };
}
