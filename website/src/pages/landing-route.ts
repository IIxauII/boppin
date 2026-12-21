import { SHARE_ID_PATTERN } from "@boppin/bop";
import type { PageOptions } from "../components/layout";
import type { Reader } from "../rules/reader";
import type { Redirect } from "../rules/redirect";
import { shownUrl } from "../rules/saved-music-app";
import { landingPageOptions, type SourceMusicAppsOnPage } from "./landing";

/** Old `/?r=<id>` links are still around, and the bop page answers for an ID that doesn't exist. */
export function landingRoute(
  url: URL,
  { language }: Reader,
  sourceMusicApps: SourceMusicAppsOnPage,
): PageOptions | Redirect {
  const id = url.searchParams.get("r");
  if (id !== null && SHARE_ID_PATTERN.test(id)) {
    return { status: 301, redirect: shownUrl(id), publicFor: 86_400 };
  }
  return landingPageOptions({ origin: url.origin, language, sourceMusicApps });
}
