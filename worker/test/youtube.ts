import { INNERTUBE_SWITCH } from "../src/music-apps/innertube";
import searchNoneJson from "./fixtures/youtube-search-none.json?raw";
import type { Recorded } from "./helpers";

const API = "https://www.googleapis.com/youtube/v3/";
const INNERTUBE = "https://music.youtube.com/youtubei/v1/search";
export const YOUTUBE_TEST_KEY = "test-key";

export interface YouTubeAnswers {
  search: Recorded;
  videos: Recorded;
  innerTube: Recorded;
}

const NOTHING: YouTubeAnswers = {
  search: { body: searchNoneJson },
  videos: { status: 404 },
  innerTube: { status: 404 },
};

let answers: YouTubeAnswers = NOTHING;
export const youTubeCalls: string[] = [];

/** For the tests' lines' fetcher (`test/lines.ts`): null for an address not YouTube's. Until a test says otherwise, the search finds no video. */
export function youTubeFetch(url: string): Promise<Response> | null {
  if (url.startsWith(INNERTUBE)) {
    youTubeCalls.push("innertube");
    return Promise.resolve(new Response(answers.innerTube.body ?? "", { status: answers.innerTube.status ?? 200 }));
  }
  if (!url.startsWith(API)) return null;
  const call = new URL(url).pathname.split("/").at(-1)!;
  youTubeCalls.push(call);
  const recorded = call === "search" ? answers.search : call === "videos" ? answers.videos : { status: 404 };
  return Promise.resolve(
    new Response(recorded.body ?? "", { status: recorded.status ?? 200, headers: recorded.headers }),
  );
}

export function youTubeAnswers(next: Partial<YouTubeAnswers>): void {
  answers = { ...NOTHING, ...next };
}

let secrets: Record<string, string> = {};

/** The secrets `switchOnYouTube` set, which the tests' lines and stores read (`test/lines.ts`). */
export function youTubeSecrets(): Record<string, string> {
  return secrets;
}

/**
 * Tests run without the key, so the YouTube finder is switched off. This sets the test key until
 * `forgetYouTube`, and with `innerTube` the InnerTube fallback's switch.
 */
export function switchOnYouTube(options: { innerTube?: boolean } = {}): void {
  secrets = { YOUTUBE_API_KEY: YOUTUBE_TEST_KEY, ...(options.innerTube === true ? { [INNERTUBE_SWITCH]: "on" } : {}) };
}

/** Back to finding no video; with `calls`, the calls seen so far are forgotten too and the finder is switched off again. */
export function forgetYouTube(what: { calls: boolean }): void {
  answers = NOTHING;
  if (what.calls) {
    youTubeCalls.length = 0;
    secrets = {};
  }
}
