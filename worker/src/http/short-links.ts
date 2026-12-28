import {
  findTrackUrl,
  linkUrl,
  refused,
  SOURCE_MUSIC_APP_LINKS,
  type ShortLinkRoute,
  type ShortRef,
  type SourceMusicAppId,
  type TrackRef,
} from "@boppin/paste";
import { musicAppNotAnswering } from "./errors";
import { ask, type Answer } from "./http";
import type { Fetcher } from "../lib/types";

const MAX_HOPS = 5;
const BODY_LIMIT_BYTES = 512 * 1024;

function asTrack(url: URL, musicApp: SourceMusicAppId): TrackRef | null {
  const links = SOURCE_MUSIC_APP_LINKS[musicApp];
  const read = links.read(linkUrl(url));
  if (read === null) return null;
  if (read.kind === "other-page") throw refused("notASong");
  if (read.kind !== "track") return null;
  return {
    kind: "track",
    musicApp,
    id: read.id,
    storefront: read.storefront ?? null,
    canonical: links.canonical(read.id),
  };
}

function askHop(fetcher: Fetcher, url: string, route: ShortLinkRoute): Promise<Answer<string | null>> {
  const options = { label: "Short link", redirect: "manual" } as const;
  return route.page?.hosts.test(new URL(url).hostname) === true
    ? ask(fetcher, url, { ...options, read: { maxBytes: BODY_LIMIT_BYTES } })
    : ask(fetcher, url, { ...options, read: "none" });
}

export async function expandShortLink(fetcher: Fetcher, short: ShortRef): Promise<TrackRef> {
  const gone = refused("musicAppShortLinkNotASong");
  const route = SOURCE_MUSIC_APP_LINKS[short.musicApp].shortLinks;
  if (route === undefined) throw new Error(`no short links: ${short.musicApp}`);
  let url = short.url;
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const answer = await askHop(fetcher, url, route);
    if (answer.kind === "redirected") {
      if (!URL.canParse(answer.location, url)) throw gone;
      const next = new URL(answer.location, url);
      if (next.protocol !== "https:" || next.port !== "" || next.username !== "" || next.password !== "") throw gone;
      const track = asTrack(next, short.musicApp);
      if (track !== null) return track;
      if (route.hops?.test(next.hostname) !== true) throw gone;
      url = next.toString();
      continue;
    }
    if (answer.kind === "failed") {
      const { status } = answer;
      // A 2xx fails when its page breaks off mid-read.
      if (status === null || (status >= 200 && status < 300)) throw answer.error;
      // The music app blocks boppin or is down: the same link can work a minute later.
      if (status === 403 || status === 429 || status >= 500) throw musicAppNotAnswering();
    }
    if (answer.kind !== "answered" || answer.body === null) throw gone;
    const found = findTrackUrl(answer.body, short.musicApp);
    if (found === null || !URL.canParse(found)) throw gone;
    const track = asTrack(new URL(found), short.musicApp);
    if (track !== null) return track;
    throw gone;
  }
  throw gone;
}
