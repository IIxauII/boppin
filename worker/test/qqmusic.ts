import searchNoneJson from "./fixtures/qqmusic-search-none.json?raw";
import { recordedResponse, type Recorded } from "./recorded";

const SEARCH = "https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg";
const DETAIL = "https://u.y.qq.com/cgi-bin/musicu.fcg";

export interface QqMusicAnswers {
  readonly search: Recorded;
  readonly detail: Recorded;
}

const NOTHING: QqMusicAnswers = { search: { body: searchNoneJson }, detail: { status: 500 } };

let answers: QqMusicAnswers = NOTHING;
export const qqMusicCalls: string[] = [];

export function qqMusicFetch(url: string): Promise<Response> | null {
  const recorded = url.startsWith(SEARCH) ? answers.search : url.startsWith(DETAIL) ? answers.detail : null;
  if (recorded === null) return null;
  qqMusicCalls.push(url);
  return Promise.resolve(recordedResponse(recorded));
}

export function qqMusicAnswers(next: Partial<QqMusicAnswers>): void {
  answers = { ...NOTHING, ...next };
}

export function forgetQqMusic(what: { readonly calls: boolean }): void {
  answers = NOTHING;
  if (what.calls) qqMusicCalls.length = 0;
}
