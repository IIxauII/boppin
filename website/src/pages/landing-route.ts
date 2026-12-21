import { SHARE_ID_PATTERN } from "@boppin/bop";
import type { Reader } from "../rules/reader";
import { shownUrl } from "../rules/saved-music-app";
import { landingPage, type SourceMusicAppsOnPage } from "./landing";

/** Old `/?r=<id>` links are still around, and the bop page answers for an ID that doesn't exist. */
export function landingRoute(url: URL, { language }: Reader, sourceMusicApps: SourceMusicAppsOnPage): Response {
  const id = url.searchParams.get("r");
  if (id !== null && SHARE_ID_PATTERN.test(id)) {
    return new Response(null, {
      status: 301,
      headers: { Location: shownUrl(id), "Cache-Control": "public, max-age=86400" },
    });
  }
  return landingPage({ origin: url.origin, language, sourceMusicApps });
}
