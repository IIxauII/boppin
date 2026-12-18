import { recordedResponse, type Recorded } from "./recorded";

export interface MusicBrainzCall {
  readonly isrc: string;
  readonly at: number;
}

export interface MusicBrainzSearch {
  readonly query: string;
  readonly at: number;
}

type Answer = (isrc: string) => Recorded | Promise<Recorded>;
type SearchAnswer = (query: string) => Recorded | Promise<Recorded>;

const NOT_FOUND: Answer = () => ({ status: 404, body: '{"error":"Not Found"}' });
const NO_RECORDING: SearchAnswer = () => ({
  body: '{"created":"2026-11-25T21:50:00.000Z","count":0,"offset":0,"recordings":[]}',
});

let answer: Answer = NOT_FOUND;
let searchAnswer: SearchAnswer = NO_RECORDING;
export const musicBrainzCalls: MusicBrainzCall[] = [];
export const musicBrainzSearches: MusicBrainzSearch[] = [];

/** The call is noted before the first await, as a line's fetcher must take the request in the turn it is called. */
export function musicBrainzFetch(url: string): Promise<Response> | null {
  const isrc = /^https:\/\/musicbrainz\.org\/ws\/2\/isrc\/([^?]+)/u.exec(url)?.[1];
  const search = url.startsWith("https://musicbrainz.org/ws/2/recording?")
    ? new URL(url).searchParams.get("query")
    : null;
  if (isrc === undefined && search === null) return null;
  return (async () => {
    let recorded: Recorded;
    if (search === null) {
      musicBrainzCalls.push({ isrc: isrc!, at: Date.now() });
      recorded = await answer(decodeURIComponent(isrc!));
    } else {
      musicBrainzSearches.push({ query: search, at: Date.now() });
      recorded = await searchAnswer(search);
    }
    return recordedResponse(recorded);
  })();
}

export function musicBrainzAnswers(next: Answer | Readonly<Record<string, Recorded>>): void {
  answer = typeof next === "function" ? next : (isrc) => next[isrc] ?? NOT_FOUND(isrc);
}

export function relation(resource: string) {
  return { type: "free streaming", "target-type": "url", url: { resource } };
}

export function musicBrainzSearchAnswers(next: SearchAnswer): void {
  searchAnswer = next;
}

export function musicBrainzHeld(answers: Readonly<Record<string, Recorded>>): { readonly release: () => void } {
  const line = { held: true };
  musicBrainzAnswers(async (isrc) => {
    // Not a promise the test resolves: one from the test's request would keep the line's object from taking calls.
    while (line.held) await scheduler.wait(10);
    return answers[isrc] ?? NOT_FOUND(isrc);
  });
  return { release: () => void (line.held = false) };
}

export function forgetMusicBrainz(what: { readonly calls: boolean }): void {
  answer = NOT_FOUND;
  searchAnswer = NO_RECORDING;
  if (what.calls) {
    musicBrainzCalls.length = 0;
    musicBrainzSearches.length = 0;
  }
}
