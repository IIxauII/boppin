import { PasteError } from "./errors";
import { ask, type Answer } from "./http";
import { findTrackUrl, parseLink, type ShortRef, type SourceAppId, type TrackRef } from "./parse-url";
import { musicServiceNotAnswering } from "../apps/catalog";
import { SOURCE_APPS, type ShortLinkRoute } from "../source-apps";
import type { Fetcher } from "../types";

const MAX_HOPS = 5;
const BODY_LIMIT_BYTES = 512 * 1024;

function asTrack(url: string, app: SourceAppId): TrackRef | null {
  try {
    const parsed = parseLink(url);
    return parsed.kind === "track" && parsed.provider === app ? parsed : null;
  } catch (error) {
    if (error instanceof PasteError && error.code === "unsupported_type") throw error;
    return null;
  }
}

function askHop(fetcher: Fetcher, url: string, route: ShortLinkRoute): Promise<Answer<string | null>> {
  const options = { label: "Short link", redirect: "manual" } as const;
  return route.page?.hosts.test(new URL(url).hostname)
    ? ask(fetcher, url, { ...options, read: { maxBytes: BODY_LIMIT_BYTES } })
    : ask(fetcher, url, { ...options, read: "none" });
}

/**
 * Short links answer with a redirect, or with an HTML page that contains the track URL. Either has
 * to lead to a song in the short link's own app, by the route its entry gives. A request that gets
 * no answer, or a page that breaks off mid-read, rejects with its own error: that is the App
 * failing, not the link leading nowhere. So is a 403, a 429 or a 5xx, the App blocking boppin or
 * down: the same link can work a minute later.
 */
export async function expandShortLink(fetcher: Fetcher, short: ShortRef): Promise<TrackRef> {
  const gone = new PasteError("not_found", "That short link doesn't lead to a song. Paste the full song link instead.");
  const route = SOURCE_APPS.find((app) => app.id === short.provider)?.links.shortLinks;
  if (route === undefined) throw new Error(`no short links: ${short.provider}`);
  let url = short.url;
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const answer = await askHop(fetcher, url, route);
    if (answer.kind === "redirected") {
      const next = new URL(answer.location, url);
      if (next.protocol !== "https:") throw gone;
      const track = asTrack(next.toString(), short.provider);
      if (track !== null) return track;
      if (!route.hops?.test(next.hostname)) throw gone;
      url = next.toString();
      continue;
    }
    if (answer.kind === "failed") {
      const { status } = answer;
      if (status === null || (status >= 200 && status < 300)) throw answer.error;
      if (status === 403 || status === 429 || status >= 500) throw musicServiceNotAnswering();
    }
    // Any other status, a page off the route's page hosts (never read, so without a body), and a page over the cap all lead nowhere.
    if (answer.kind !== "answered" || answer.body === null) throw gone;
    const found = findTrackUrl(answer.body, short.provider);
    const track = found === null ? null : asTrack(found, short.provider);
    if (track !== null) return track;
    throw gone;
  }
  throw gone;
}
