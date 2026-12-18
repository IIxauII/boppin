import searchNoneJson from "./fixtures/bandcamp-search-none.json?raw";
import { recordedResponse, type Recorded } from "./recorded";

const SEARCH = "https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic";
const TRACK_PAGE = /^https:\/\/[a-z0-9-]+\.bandcamp\.com\/track\//u;

export interface BandcampAnswers {
  readonly search: Recorded;
  readonly pages: Readonly<Record<string, Recorded>>;
}

const NOTHING: BandcampAnswers = { search: { body: searchNoneJson }, pages: {} };

let answers: BandcampAnswers = NOTHING;
export const bandcampCalls: string[] = [];

export function bandcampFetch(url: string): Promise<Response> | null {
  const recorded =
    url === SEARCH ? answers.search : TRACK_PAGE.test(url) ? (answers.pages[url] ?? { status: 404 }) : null;
  if (recorded === null) return null;
  bandcampCalls.push(url);
  return Promise.resolve(recordedResponse(recorded));
}

export function bandcampAnswers(next: Partial<BandcampAnswers>): void {
  answers = { ...NOTHING, ...next };
}

export function forgetBandcamp(what: { readonly calls: boolean }): void {
  answers = NOTHING;
  if (what.calls) bandcampCalls.length = 0;
}
