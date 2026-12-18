/** The iTunes Search/Lookup API, while it isn't throttling boppin. */
import { ask } from "../lib/http";
import { ThrottledError } from "../lib/errors";
import { field, list, text } from "../lib/json";
import { describe, type Log } from "../lib/log";
import { ThrottleGate } from "../lib/throttle-gate";
import type { Candidate, Fetcher, SharedCache } from "../types";
import { artwork600 } from "./apple-artwork";

const ITUNES = "https://itunes.apple.com";

/**
 * How long one refusal keeps us away from the iTunes API. Deliberately longer than its Retry-After
 * (about a minute): from Cloudflare the API refused 227 of 227 probe requests, so trying again
 * every minute mostly buys another wasted call.
 */
const BACKOFF_SECONDS = 600;
const GATE_KEY = "https://gate.boppin.invalid/itunes";

/** One per isolate (see ThrottleGate): a broken cache never fails a look. */
export function itunesGate(sharedCache: () => SharedCache | null): ItunesGate {
  return { [GATE]: new ThrottleGate(GATE_KEY, sharedCache) };
}

const GATE = Symbol("ItunesGate");

/** Opaque: only `throughGate` reads or closes it. */
export interface ItunesGate {
  readonly [GATE]: Readonly<ThrottleGate>;
}

/** Makes a call to the iTunes API unless the gate is closed. Never throws: `ok` is false when the call wasn't made or failed. */
export type ViaItunes = <T>(
  call: () => Promise<T>,
) => Promise<{ readonly ok: true; readonly value: T } | { readonly ok: false }>;

export function throughGate(deps: {
  readonly gate: ItunesGate;
  readonly now: () => number;
  readonly log: Log;
}): ViaItunes {
  const gate = deps.gate[GATE];
  return async (call) => {
    if (!(await gate.isOpen(deps.now()))) return { ok: false };
    try {
      return { ok: true, value: await call() };
    } catch (error) {
      if (error instanceof ThrottledError) {
        deps.log({ event: "itunes_throttled", retryAfterSeconds: error.retryAfterSeconds });
        // Read again: each refusal starts a fresh back-off from when it came.
        await gate.close(deps.now(), BACKOFF_SECONDS);
      } else {
        deps.log({ event: "itunes_failed", error: describe(error) });
      }
      return { ok: false };
    }
  };
}

function fromItunes(song: unknown): Candidate | null {
  const id = field(song, "trackId");
  const title = text(field(song, "trackName"));
  const viewUrl = text(field(song, "trackViewUrl"));
  if (field(song, "kind") !== "song" || typeof id !== "number" || title === null || viewUrl === null) return null;
  const url = new URL(viewUrl);
  url.searchParams.delete("uo");
  const length = field(song, "trackTimeMillis");
  return {
    trackId: String(id),
    url: url.toString(),
    title,
    artist: text(field(song, "artistName")) ?? "",
    album: text(field(song, "collectionName")),
    durationMs: typeof length === "number" ? length : null,
    artworkUrl: artwork600(field(song, "artworkUrl100")),
    isrc: null,
  };
}

/** iTunes throttles with a 403 as well as a 429. */
async function itunes(fetcher: Fetcher, path: string): Promise<Candidate[]> {
  const answer = await ask(fetcher, `${ITUNES}${path}`, { label: "iTunes", read: "json", refuses: [403, 429] });
  if (answer.kind === "refused") throw new ThrottledError("iTunes", answer.status, answer.retryAfterSeconds);
  if (answer.kind !== "answered") throw answer.error;
  return list(field(answer.body, "results"))
    .map((song) => fromItunes(song))
    .filter((candidate) => candidate !== null);
}

export function itunesLookup(fetcher: Fetcher, id: string, storefront: string): Promise<Candidate[]> {
  return itunes(fetcher, `/lookup?id=${encodeURIComponent(id)}&country=${storefront}&entity=song`);
}

export function itunesSearch(fetcher: Fetcher, term: string, storefront: string): Promise<Candidate[]> {
  return itunes(fetcher, `/search?term=${encodeURIComponent(term)}&entity=song&country=${storefront}&limit=15`);
}
