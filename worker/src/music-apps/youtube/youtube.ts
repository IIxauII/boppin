import { BudgetSpent, NotAnswered, musicAppNotAnswering, noSongAt } from "../../http/errors";
import { type TrackOf, youTubeLinks, VIDEO_ID } from "@boppin/paste";
import { ask, isoDurationMs } from "../../http/http";
import { field, list } from "../../lib/json";
import { log, type Log } from "../../lib/log";
import { pickBestMatch, titleForSearch } from "../../matching/normalize";
import type { QueuedFinder } from "../finder-types";
import type { SecretValues } from "../../lib/secrets";
import type { MusicAppLink } from "@boppin/bop";
import type { Candidate, Fetcher, TrackMeta } from "../../lib/types";
import { findInnerTubeLink, INNERTUBE_SWITCH } from "./innertube";

export const YOUTUBE_SECRETS = ["YOUTUBE_API_KEY"] as const;

const API = "https://www.googleapis.com/youtube/v3";
const OEMBED = "https://www.youtube.com/oembed";
/**
 * Measured: 400 or 404 (which `ask` already answers as missing) for an ID no video has; reported, not measured: 401 for
 * a private video or one that can't be embedded.
 */
const NO_VIDEO = [400, 401];
/** YouTube generates an "Artist - Topic" upload from what the label delivered: no music video, no re-upload. */
const TOPIC = " - Topic";
const SEARCH_RESULTS = 10;
/** A rejected key answers 400 (`API_KEY_INVALID`) or 403, and a spent quota 403 (`quotaExceeded`). */
const REFUSED = [400, 401, 403, 429];
const SEARCH_LABEL = "YouTube search";
/** An error answer is under 2 kB. */
const REFUSAL_LIMIT_BYTES = 16 * 1024;

export function canSearchYouTube(details: TrackMeta): boolean {
  return details.artist.length > 0 && details.durationMs !== null;
}

export async function findYouTubeLink(
  fetcher: Fetcher,
  details: TrackMeta,
  secrets: SecretValues,
  logTo: Log,
): Promise<MusicAppLink | null> {
  const call = dataApi(fetcher, secrets, (entry) => {
    logTo({ ...entry, finder: "youtube" });
  });
  const query = new URLSearchParams({
    part: "snippet",
    type: "video",
    regionCode: "DE",
    maxResults: String(SEARCH_RESULTS),
    q: `${details.artist} ${titleForSearch(details.title)}`,
  });
  const ids = topicVideoIds(await call(SEARCH_LABEL, `${API}/search?${query.toString()}`));
  if (ids.length === 0) return null;
  const videos = new URLSearchParams({ part: "snippet,contentDetails", id: ids.join(",") });
  const best = pickBestMatch(details, candidates(await call("YouTube videos", `${API}/videos?${videos.toString()}`)));
  return best === null ? null : { musicApp: "youtube", trackId: best.trackId, url: best.url, match: "fuzzy" };
}

export interface YouTubeLook {
  readonly source: (track: TrackOf<"youtube">) => Promise<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>;
}

export function youTubeLook(fetcher: Fetcher, secrets: SecretValues, logTo: Log): YouTubeLook {
  return {
    async source(track) {
      const watch = `https://www.youtube.com/watch?v=${track.id}`;
      const oembed = await ask(fetcher, `${OEMBED}?format=json&url=${encodeURIComponent(watch)}`, {
        label: "YouTube oEmbed",
        read: "json",
        refuses: NO_VIDEO,
      });
      if (oembed.kind === "missing" || oembed.kind === "refused") throw noSongAt("youtube");
      if (oembed.kind !== "answered") throw oembed.error;
      const title = text(field(oembed.body, "title"));
      if (title === null) throw new Error("YouTube's oEmbed answered without a title");
      const channel = text(field(oembed.body, "author_name")) ?? "";

      const call = dataApi(fetcher, secrets, (entry) => {
        logTo({ ...entry, source: "youtube" });
      });
      let videos: unknown;
      try {
        const query = new URLSearchParams({ part: "contentDetails", id: track.id });
        videos = await call("YouTube videos", `${API}/videos?${query.toString()}`);
      } catch (error) {
        if (error instanceof NotAnswered) throw musicAppNotAnswering();
        throw error;
      }
      const video = list(field(videos, "items")).find((item) => field(item, "id") === track.id);
      if (video === undefined) throw noSongAt("youtube");

      const meta: TrackMeta = {
        title,
        artist: channel.endsWith(TOPIC) ? channel.slice(0, -TOPIC.length) : channel,
        album: null,
        durationMs: isoDurationMs(field(video, "contentDetails", "duration")),
        // oEmbed's thumbnail is a video frame, or on a Topic upload the cover in black bars.
        artworkUrl: null,
        isrc: null,
      };
      return {
        meta,
        link: { musicApp: "youtube", trackId: track.id, url: youTubeLinks.canonical(track.id), match: "source" },
      };
    },
  };
}

function dataApi(
  fetcher: Fetcher,
  secrets: SecretValues,
  logTo: Log,
): (label: string, url: string) => Promise<unknown> {
  // In a header, so the key is in no URL a log or an error might print.
  const headers = { "X-goog-api-key": secrets.YOUTUBE_API_KEY ?? "" };
  return async (label, url) => {
    const answer = await ask(fetcher, url, {
      label,
      read: "json",
      headers,
      refuses: REFUSED,
      readRefusal: { maxBytes: REFUSAL_LIMIT_BYTES },
      redirect: "manual",
    });
    if (answer.kind === "answered") return answer.body;
    if (answer.kind === "refused") {
      const keyRejected = answer.status === 400 || answer.status === 401;
      logTo({ event: keyRejected ? "key_rejected" : "youtube_refused", call: label, status: answer.status });
      // Only the search's own refusal means the day's searches are spent: refused details come after a search YouTube
      // counted.
      if (label === SEARCH_LABEL && answer.status === 403 && quotaExceeded(answer.body))
        throw new BudgetSpent(answer.error.message);
      throw new NotAnswered(answer.error.message);
    }
    throw answer.error;
  };
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

/** A search item's title is HTML-escaped, so only the channel's suffix is read from it. */
function topicVideoIds(body: unknown): string[] {
  const items = field(body, "items");
  if (!Array.isArray(items)) return [];
  return items.flatMap((item) => {
    const id = field(field(item, "id"), "videoId");
    const channel = field(field(item, "snippet"), "channelTitle");
    return typeof id === "string" && VIDEO_ID.test(id) && typeof channel === "string" && channel.endsWith(TOPIC)
      ? [id]
      : [];
  });
}

function candidates(body: unknown): Candidate[] {
  const items = field(body, "items");
  if (!Array.isArray(items)) return [];
  return items.flatMap((item) => {
    const id = field(item, "id");
    const snippet = field(item, "snippet");
    const title = field(snippet, "title");
    const channel = field(snippet, "channelTitle");
    const durationMs = isoDurationMs(field(item, "contentDetails", "duration"));
    if (
      typeof id !== "string" ||
      !VIDEO_ID.test(id) ||
      typeof title !== "string" ||
      typeof channel !== "string" ||
      !channel.endsWith(TOPIC)
    )
      return [];
    return [
      {
        trackId: id,
        url: youTubeLinks.canonical(id),
        title,
        artist: channel.slice(0, -TOPIC.length),
        album: null,
        durationMs,
        artworkUrl: null,
        isrc: null,
      },
    ];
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

export const youTubeFinder: QueuedFinder = {
  name: "youtube",
  musicApps: ["youtube"],
  secrets: YOUTUBE_SECRETS,
  switches: [INNERTUBE_SWITCH],
  canRun: canSearchYouTube,
  queued: {
    gapMs: 1000,
    // Another try would spend another of the day's searches.
    tries: 1,
    // The project's default quota, but YouTube's day starts at midnight Pacific Time and the line's at midnight UTC, so
    // `quotaExceeded` can still come.
    perDay: 100,
    // Re-checks search too, so this keeps the day's searches for new bops.
    askAgainAfterMs: 30 * 24 * 60 * 60 * 1000,
    // MusicBrainz's link is exact, and a real link is never replaced.
    follows: "musicbrainz",
  },
  async ask(details, fetcher, secrets) {
    const link = await findYouTubeLink(fetcher, details, secrets, log);
    return link === null ? [] : [link];
  },
  async whenBudgetSpent(details, fetcher, secrets) {
    if (secrets[INNERTUBE_SWITCH] !== "on")
      throw new NotAnswered(`the InnerTube fallback's switch ${INNERTUBE_SWITCH} isn't on`);
    const link = await findInnerTubeLink(fetcher, details, log);
    return link === null ? [] : [link];
  },
};
