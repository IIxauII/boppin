import searchNoneJson from "./fixtures/bandcamp-search-none.json?raw";
import type { Recorded } from "./helpers";

const SEARCH = "https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic";
const TRACK_PAGE = /^https:\/\/[a-z0-9-]+\.bandcamp\.com\/track\//;

export interface BandcampAnswers {
  search: Recorded;
  /** By track page link. */
  pages: Record<string, Recorded>;
}

const NOTHING: BandcampAnswers = { search: { body: searchNoneJson }, pages: {} };

let answers: BandcampAnswers = NOTHING;
export const bandcampCalls: string[] = [];

/**
 * For the tests' lines' fetcher (`test/lines.ts`): null for an address not Bandcamp's. Until a
 * test says otherwise, the search finds no track. A track page a test reads through its own
 * fetcher, as a pasted song's is, never reaches this one.
 */
export function bandcampFetch(url: string): Promise<Response> | null {
  const recorded =
    url === SEARCH ? answers.search : TRACK_PAGE.test(url) ? (answers.pages[url] ?? { status: 404 }) : null;
  if (recorded === null) return null;
  bandcampCalls.push(url);
  return Promise.resolve(
    new Response(recorded.body ?? "", { status: recorded.status ?? 200, headers: recorded.headers }),
  );
}

export function bandcampAnswers(next: Partial<BandcampAnswers>): void {
  answers = { ...NOTHING, ...next };
}

/** Back to finding no track; with `calls`, the calls seen so far are forgotten too. */
export function forgetBandcamp(what: { calls: boolean }): void {
  answers = NOTHING;
  if (what.calls) bandcampCalls.length = 0;
}
