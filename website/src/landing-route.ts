// The only module that reads the landing page's old `/?r=` address (`@boppin/paste` recognises a
// pasted `/?r=` link on its own and never imports this module). Which Saved music app notice a state shows
// is decided in saved-music-app.ts.

import { SHARE_ID_PATTERN } from "@boppin/bop";
import { landingDecision, shownUrl } from "./saved-music-app";
import { landingPage, type SourceAppsOnPage } from "./landing";

/**
 * How much of a failed paste goes back in the box: the form body may be up to 8 kB. Not `parseLink`'s
 * limit on a trimmed paste: same number, separate rules.
 */
const ECHO_LIMIT = 2048;

/**
 * `/?r=<id>` once showed a finished bop under the paste box. Such links are still around, so they go
 * to the share page, unlooked-up: the share page answers for an ID that doesn't exist.
 */
export function landingRoute(request: Request, url: URL, sourceApps: SourceAppsOnPage): Response {
  const id = url.searchParams.get("r");
  if (id !== null && SHARE_ID_PATTERN.test(id)) {
    return new Response(null, { status: 301, headers: { Location: shownUrl(id), "Cache-Control": "public, max-age=86400" } });
  }
  return landingPage({ shows: "paste-box", origin: url.origin, sourceApps, savedMusicAppView: landingDecision(request, url, "paste-box") });
}

/** The paste goes back in the box untrimmed. */
export function pasteFailedPage(request: Request, url: URL, failure: { pasted: string; message: string; status: number; sourceApps: SourceAppsOnPage }): Response {
  const savedMusicAppView = landingDecision(request, url, "paste-failed");
  return landingPage({ shows: "paste-failed", origin: url.origin, sourceApps: failure.sourceApps, pasted: failure.pasted.slice(0, ECHO_LIMIT), error: failure.message, savedMusicAppView }, failure.status);
}
