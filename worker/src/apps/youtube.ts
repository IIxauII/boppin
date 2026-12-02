/**
 * How boppin reaches YouTube Music. A pasted video: its title and channel from oEmbed, which needs
 * no key, and its length from the Data API's video details, one unit of the day's 10,000 and not
 * the search's (#78). A link for a song pasted elsewhere, when MusicBrainz has none: the Data API's
 * search, then its video details for the length. Only an auto-generated "Artist - Topic" upload is
 * taken, the song as the label delivered it, not a music video or someone's re-upload.
 */
import { BudgetSpent, NotAnswered, PasteError, musicServiceNotAnswering } from "../lib/errors";
import { ask, isoDurationMs } from "../lib/http";
import { field } from "../lib/json";
import { log } from "../lib/log";
import { pickBestMatch, titleForSearch } from "../lib/normalize";
import type { LinkUrl } from "../lib/link-url";
import type { QueuedFinder } from "../real-links";
import type { SecretValues } from "../secrets";
import type { SourceAppLinks, TrackOf } from "../source-apps";
import type { AppLink } from "@boppin/bop";
import type { Candidate, Fetcher, TrackMeta } from "../types";
import { findInnerTubeLink, INNERTUBE_SWITCH } from "./innertube";

const WATCH_HOSTS = new Set(["music.youtube.com", "youtube.com", "www.youtube.com", "m.youtube.com"]);
const OTHER_PAGES = new Set(["playlist", "browse", "channel"]);
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

function videoIdIn({ host, segments, url }: LinkUrl): string | null {
  if (host === "youtu.be") return segments.length === 1 ? segments[0]! : null;
  return WATCH_HOSTS.has(host) && segments.join("/") === "watch" ? url.searchParams.get("v") : null;
}

/** youtu.be carries the video's ID, so it needs no hop: it is no short link. */
export const youTubeLinks: SourceAppLinks = {
  read(link) {
    const { host, segments } = link;
    if (host !== "youtu.be" && host !== "youtube.com" && !host.endsWith(".youtube.com")) return null;
    const id = videoIdIn(link);
    if (id !== null && VIDEO_ID.test(id)) return { kind: "track", id };
    return host !== "youtu.be" && (segments[0]?.startsWith("@") === true || OTHER_PAGES.has(segments[0] ?? "")) ? { kind: "other-page" } : { kind: "no-song" };
  },
  /** The Catalog's App is YouTube Music, so a youtube.com or youtu.be paste is keyed and linked as its link. */
  canonical: (id) => `https://music.youtube.com/watch?v=${id}`,
};

export const YOUTUBE_SECRETS = ["YOUTUBE_API_KEY"] as const;

type Log = (entry: Record<string, unknown>) => void;

const API = "https://www.googleapis.com/youtube/v3";
const OEMBED = "https://www.youtube.com/oembed";
/** Measured: 400 or 404 (which `ask` already answers as missing) for an ID no video has. Reported, not measured: 401 for a private video or one that can't be embedded. */
const NO_VIDEO = [400, 401];
const TOPIC = " - Topic";
const SEARCH_RESULTS = 10;
/**
 * A rejected key answers 400 (`API_KEY_INVALID`) or 403, and a spent quota 403 (`quotaExceeded`).
 * None says anything about the song.
 */
const REFUSED = [400, 401, 403, 429];
const SEARCH_LABEL = "YouTube search";
/** An error answer is under 2 kB. */
const REFUSAL_LIMIT_BYTES = 16 * 1024;

/** The fuzzy rule needs a length on both sides, and every video has one. */
export function canSearchYouTube(details: TrackMeta): boolean {
  return details.artist.length > 0 && details.durationMs !== null;
}

/**
 * One search, and a second call only when it has a Topic upload. Throws `NotAnswered` when YouTube
 * refuses the key or the quota is spent, and any other error when a call gets no answer.
 */
export async function findYouTubeLink(fetcher: Fetcher, details: TrackMeta, secrets: SecretValues, log: Log): Promise<AppLink | null> {
  const call = dataApi(fetcher, secrets, (entry) => log({ ...entry, finder: "youtube" }));
  const query = new URLSearchParams({ part: "snippet", type: "video", regionCode: "DE", maxResults: String(SEARCH_RESULTS), q: `${details.artist} ${titleForSearch(details.title)}` });
  const ids = topicVideoIds(await call(SEARCH_LABEL, `${API}/search?${query}`));
  if (ids.length === 0) return null;
  const videos = new URLSearchParams({ part: "snippet,contentDetails", id: ids.join(",") });
  const best = pickBestMatch(details, candidates(await call("YouTube videos", `${API}/videos?${videos}`)));
  return best === null ? null : { provider: "youtube", providerId: best.providerId, url: best.url, match: "fuzzy" };
}

export interface YouTubeLook {
  source(track: TrackOf<"youtube">): Promise<{ meta: TrackMeta; link: AppLink }>;
}

/**
 * No route gives an ISRC, so a paste goes through the ISRC sources. The pasted link is the bop's
 * YouTube Music link whether or not the video is a Topic upload.
 */
export function youTubeLook(fetcher: Fetcher, secrets: SecretValues, log: Log): YouTubeLook {
  return {
    async source(track) {
      const watch = `https://www.youtube.com/watch?v=${track.id}`;
      const oembed = await ask(fetcher, `${OEMBED}?format=json&url=${encodeURIComponent(watch)}`, { label: "YouTube oEmbed", read: "json", refuses: NO_VIDEO });
      if (oembed.kind === "missing" || oembed.kind === "refused") throw noSong();
      if (oembed.kind !== "answered") throw oembed.error;
      const title = text(field(oembed.body, "title"));
      if (title === null) throw new Error("YouTube's oEmbed answered without a title");
      const channel = text(field(oembed.body, "author_name")) ?? "";

      const call = dataApi(fetcher, secrets, (entry) => log({ ...entry, source: "youtube" }));
      let videos: unknown;
      try {
        videos = await call("YouTube videos", `${API}/videos?${new URLSearchParams({ part: "contentDetails", id: track.id })}`);
      } catch (error) {
        if (error instanceof NotAnswered) throw musicServiceNotAnswering();
        throw error;
      }
      const items = field(videos, "items");
      const video = Array.isArray(items) ? items.find((item) => field(item, "id") === track.id) : undefined;
      if (video === undefined) throw noSong();

      const meta: TrackMeta = {
        title,
        artist: channel.endsWith(TOPIC) ? channel.slice(0, -TOPIC.length) : channel,
        album: null,
        durationMs: isoDurationMs(field(field(video, "contentDetails"), "duration") as string | undefined),
        // oEmbed's thumbnail is a video frame, a cover in black bars on a Topic upload: the bop takes the cover a finder found.
        artworkUrl: null,
        isrc: null,
      };
      return { meta, link: { provider: "youtube", providerId: track.id, url: youTubeLinks.canonical(track.id), match: "source" } };
    },
  };
}

function noSong(): PasteError {
  return new PasteError("not_found", "YouTube Music doesn't have a song at that link.");
}

/** Throws `NotAnswered` when YouTube refuses the key or the quota is spent, and any other error when a call gets no answer. */
function dataApi(fetcher: Fetcher, secrets: SecretValues, log: Log): (label: string, url: string) => Promise<unknown> {
  // In a header, so the key is in no URL a log or an error might print.
  const headers = { "X-goog-api-key": secrets.YOUTUBE_API_KEY ?? "" };
  return async (label, url) => {
    const answer = await ask(fetcher, url, { label, read: "json", headers, refuses: REFUSED, readRefusal: { maxBytes: REFUSAL_LIMIT_BYTES } });
    if (answer.kind === "answered") return answer.body;
    if (answer.kind === "refused") {
      const keyRejected = answer.status === 400 || answer.status === 401;
      log({ event: keyRejected ? "key_rejected" : "youtube_refused", call: label, status: answer.status });
      // A 403 can be the key or the quota; only its body tells. Only the search's own refusal means
      // the day's searches are spent: refused details come after a search YouTube counted.
      if (label === SEARCH_LABEL && answer.status === 403 && quotaExceeded(answer.body)) throw new BudgetSpent(answer.error.message);
      throw new NotAnswered(answer.error.message);
    }
    throw answer.error;
  };
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

/** In search order. A search item's title is HTML-escaped; only the channel's suffix is read from it. */
function topicVideoIds(body: unknown): string[] {
  const items = field(body, "items");
  if (!Array.isArray(items)) return [];
  return items.flatMap((item) => {
    const id = field(field(item, "id"), "videoId");
    const channel = field(field(item, "snippet"), "channelTitle");
    return typeof id === "string" && VIDEO_ID.test(id) && typeof channel === "string" && channel.endsWith(TOPIC) ? [id] : [];
  });
}

/** The answer is YouTube's to change, so every step into it is checked. */
function candidates(body: unknown): Candidate[] {
  const items = field(body, "items");
  if (!Array.isArray(items)) return [];
  return items.flatMap((item) => {
    const id = field(item, "id");
    const snippet = field(item, "snippet");
    const title = field(snippet, "title");
    const channel = field(snippet, "channelTitle");
    const durationMs = isoDurationMs(field(field(item, "contentDetails"), "duration") as string | undefined);
    if (typeof id !== "string" || !VIDEO_ID.test(id) || typeof title !== "string" || typeof channel !== "string" || !channel.endsWith(TOPIC)) return [];
    // The link is written for YouTube Music, the Catalog's App, as MusicBrainz's are.
    return [{ providerId: id, url: youTubeLinks.canonical(id), title, artist: channel.slice(0, -TOPIC.length), album: null, durationMs, artworkUrl: null, isrc: null }];
  });
}

function quotaExceeded(body: string | null): boolean {
  if (body === null) return false;
  try {
    const errors = field(field(JSON.parse(body), "error"), "errors");
    return Array.isArray(errors) && errors.some((error) => field(error, "reason") === "quotaExceeded");
  } catch {
    return false;
  }
}

/**
 * Asked only once MusicBrainz has answered without a YouTube link: a real link is never replaced,
 * and MusicBrainz's is exact (#78). Once the day's searches are used up, by the line's count or
 * YouTube's, it asks InnerTube instead, while the owner's switch for it is on.
 */
export const youTubeFinder: QueuedFinder = {
  name: "youtube",
  apps: ["youtube"],
  secrets: YOUTUBE_SECRETS,
  switches: [INNERTUBE_SWITCH],
  canRun: canSearchYouTube,
  queued: {
    gapMs: 1000,
    // Another try would spend another of the day's searches. A failed look's re-check asks again.
    tries: 1,
    // The project's default quota: 100 searches a day, beside 10,000 units for the video details.
    // YouTube's day starts at midnight Pacific Time and the line's at midnight UTC, so a search
    // past YouTube's count is refused as `quotaExceeded`: the line takes that as no call made and
    // asks InnerTube in its place while the switch is on.
    perDay: 100,
    // Re-checks search too (#128), but a bop at most once in 30 days, to keep the day's searches for new bops.
    askAgainAfterMs: 30 * 24 * 60 * 60 * 1000,
    follows: "musicbrainz",
  },
  async ask(details, fetcher, secrets) {
    const link = await findYouTubeLink(fetcher, details, secrets, log);
    return link === null ? [] : [link];
  },
  async whenBudgetSpent(details, fetcher, secrets) {
    // Switched off, the bop is searched again on its next look, as before the fallback.
    if (secrets[INNERTUBE_SWITCH] !== "on") throw new NotAnswered(`the InnerTube fallback's switch ${INNERTUBE_SWITCH} isn't on`);
    const link = await findInnerTubeLink(fetcher, details, log);
    return link === null ? [] : [link];
  },
};
