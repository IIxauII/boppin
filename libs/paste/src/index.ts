export { ISRC_PATTERN, asIsrc } from "./isrc";
export { LINK_PATTERN, linkIn, linkTextIn, linkUrl, type LinkUrl } from "./link-url";
export {
  findTrackUrl,
  notALink,
  notASourceApp,
  parseLink,
  songSearchWords,
  type IsrcRef,
  type ParsedLink,
  type ShareRef,
  type ShortRef,
  type TrackRef,
  type Words,
} from "./parse-url";
export { sourceAppNames, withPasteInstead } from "./paste-instead";
export { PasteError, musicServiceNotAnswering, type PasteErrorCode, type PasteInstead } from "./refusals";
export {
  SOURCE_APP_IDS,
  SOURCE_APP_LINKS,
  type LinkRead,
  type ShortLinkRoute,
  type ShortOf,
  type SourceAppId,
  type SourceAppLinks,
  type TrackOf,
} from "./source-app-links";
export { appleLinks } from "./apps/apple";
export { audiomackLinks } from "./apps/audiomack";
export { bandcampLinks } from "./apps/bandcamp";
export { deezerLinks } from "./apps/deezer";
export { isQqMusicMid, qqMusicLinks } from "./apps/qqmusic";
export { spotifyLinks } from "./apps/spotify";
export { tidalLinks } from "./apps/tidal";
export { VIDEO_ID, youTubeLinks } from "./apps/youtube";
export { SUGGEST_MIN_CHARS, type SongRow, type SuggestRefusal } from "./suggestions";
