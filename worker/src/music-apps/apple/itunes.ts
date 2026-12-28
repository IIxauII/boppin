import { ask } from "../../http/http";
import { ThrottledError } from "../../http/errors";
import { field, list, text } from "../../lib/json";
import { describe, type Log } from "../../lib/log";
import { ThrottleGate } from "../../http/throttle-gate";
import type { Candidate, Fetcher, SharedCache } from "../../lib/types";
import { artwork600 } from "./apple-artwork";

const ITUNES = "https://itunes.apple.com";

/**
 * Longer than Apple's Retry-After of about a minute: from Cloudflare the API refused 227 of 227 probes, so trying again
 * every minute only wastes calls.
 */
const BACKOFF_SECONDS = 600;
const GATE_KEY = "https://gate.boppin.invalid/itunes";

export function itunesGate(sharedCache: () => SharedCache | null): ItunesGate {
  return { [GATE]: new ThrottleGate(GATE_KEY, sharedCache) };
}

const GATE = Symbol("ItunesGate");

export interface ItunesGate {
  readonly [GATE]: Readonly<ThrottleGate>;
}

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
        // The clock is read again: the back-off starts when the refusal came, not when the call began.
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
  if (
    field(song, "kind") !== "song" ||
    typeof id !== "number" ||
    title === null ||
    viewUrl === null ||
    !URL.canParse(viewUrl)
  )
    return null;
  const url = new URL(viewUrl);
  url.searchParams.delete("uo");
  const length = field(song, "trackTimeMillis");
  return {
    trackId: String(id),
    url: url.toString(),
    title,
    artist: text(field(song, "artistName")) ?? "",
    album: text(field(song, "collectionName")),
    durationMs: typeof length === "number" && Number.isFinite(length) && length > 0 ? length : null,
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
