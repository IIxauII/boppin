import { INNERTUBE_SWITCH } from "../src/music-apps/youtube/innertube";
import type { SecretValues } from "../src/lib/secrets";
import searchNoneJson from "./fixtures/youtube-search-none.json?raw";
import { recordedResponse, type Recorded } from "./recorded";

const API = "https://www.googleapis.com/youtube/v3/";
const INNERTUBE = "https://music.youtube.com/youtubei/v1/search";
export const YOUTUBE_TEST_KEY = "test-key";

export interface YouTubeAnswers {
  readonly search: Recorded;
  readonly videos: Recorded;
  readonly innerTube: Recorded;
}

const NOTHING: YouTubeAnswers = {
  search: { body: searchNoneJson },
  videos: { status: 404 },
  innerTube: { status: 404 },
};

let answers: YouTubeAnswers = NOTHING;
export const youTubeCalls: string[] = [];

export function youTubeFetch(url: string): Promise<Response> | null {
  if (url.startsWith(INNERTUBE)) {
    youTubeCalls.push("innertube");
    return Promise.resolve(recordedResponse(answers.innerTube));
  }
  if (!url.startsWith(API)) return null;
  const call = new URL(url).pathname.split("/").at(-1)!;
  youTubeCalls.push(call);
  const recorded = call === "search" ? answers.search : call === "videos" ? answers.videos : { status: 404 };
  return Promise.resolve(recordedResponse(recorded));
}

export function youTubeAnswers(next: Partial<YouTubeAnswers>): void {
  answers = { ...NOTHING, ...next };
}

let secrets: SecretValues = {};

export function youTubeSecrets(): SecretValues {
  return secrets;
}

export function switchOnYouTube(options: { readonly innerTube?: boolean } = {}): void {
  secrets = { YOUTUBE_API_KEY: YOUTUBE_TEST_KEY, ...(options.innerTube === true ? { [INNERTUBE_SWITCH]: "on" } : {}) };
}

export function forgetYouTube(what: { readonly calls: boolean }): void {
  answers = NOTHING;
  if (what.calls) {
    youTubeCalls.length = 0;
    secrets = {};
  }
}
