import { SHARE_ID_PATTERN } from "@boppin/bop";
import { LONGEST_PASTE } from "@boppin/paste";
import { shownUrl } from "../rules/saved-music-app";
import { landingContext, landingPage, type SourceMusicAppsOnPage } from "./landing";
import type { Language } from "@boppin/texts/website";
import { readerLanguage } from "../rules/accept";

/** Old `/?r=<id>` links are still around, and the bop page answers for an ID that doesn't exist. */
export function landingRoute(request: Request, url: URL, sourceMusicApps: SourceMusicAppsOnPage): Response {
  const id = url.searchParams.get("r");
  if (id !== null && SHARE_ID_PATTERN.test(id)) {
    return new Response(null, {
      status: 301,
      headers: { Location: shownUrl(id), "Cache-Control": "public, max-age=86400" },
    });
  }
  return landingPage(landingContext(request, url, sourceMusicApps, { shows: "paste-box" }));
}

export function pasteFailedPage(
  request: Request,
  url: URL,
  failure: {
    readonly pasted: string;
    readonly message: (language: Language) => string;
    readonly status: number;
    readonly sourceMusicApps: SourceMusicAppsOnPage;
  },
): Response {
  const state = {
    shows: "paste-failed",
    // The form body may hold more than the longest paste, which is all the box takes.
    pasted: failure.pasted.slice(0, LONGEST_PASTE),
    error: failure.message(readerLanguage(request.headers.get("Accept-Language"))),
    englishError: failure.message("en"),
  } as const;
  return landingPage(landingContext(request, url, failure.sourceMusicApps, state), failure.status);
}
