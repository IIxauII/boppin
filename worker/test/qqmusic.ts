import searchNoneJson from "./fixtures/qqmusic-search-none.json?raw";
import type { Recorded } from "./helpers";

const SEARCH = "https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg";
const DETAIL = "https://u.y.qq.com/cgi-bin/musicu.fcg";

export interface QqMusicAnswers {
  search: Recorded;
  detail: Recorded;
}

const NOTHING: QqMusicAnswers = { search: { body: searchNoneJson }, detail: { status: 500 } };

let answers: QqMusicAnswers = NOTHING;
export const qqMusicCalls: string[] = [];

/** For the tests' lines' fetcher (`test/lines.ts`): null for an address not QQ Music's. Until a test says otherwise, the search finds no song. */
export function qqMusicFetch(url: string): Promise<Response> | null {
  const recorded = url.startsWith(SEARCH) ? answers.search : url.startsWith(DETAIL) ? answers.detail : null;
  if (recorded === null) return null;
  qqMusicCalls.push(url);
  return Promise.resolve(
    new Response(recorded.body ?? "", { status: recorded.status ?? 200, headers: recorded.headers }),
  );
}

export function qqMusicAnswers(next: Partial<QqMusicAnswers>): void {
  answers = { ...NOTHING, ...next };
}

/** Back to finding no song; with `calls`, the calls seen so far are forgotten too. */
export function forgetQqMusic(what: { calls: boolean }): void {
  answers = NOTHING;
  if (what.calls) qqMusicCalls.length = 0;
}
