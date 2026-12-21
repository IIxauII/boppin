import { SHARE_ID_PATTERN } from "@boppin/bop";
import { shownUrl } from "../rules/saved-music-app";
import { landingContext, landingPage, type SourceMusicAppsOnPage } from "./landing";

/** Old `/?r=<id>` links are still around, and the bop page answers for an ID that doesn't exist. */
export function landingRoute(request: Request, url: URL, sourceMusicApps: SourceMusicAppsOnPage): Response {
  const id = url.searchParams.get("r");
  if (id !== null && SHARE_ID_PATTERN.test(id)) {
    return new Response(null, {
      status: 301,
      headers: { Location: shownUrl(id), "Cache-Control": "public, max-age=86400" },
    });
  }
  return landingPage(landingContext(request, url, sourceMusicApps));
}
