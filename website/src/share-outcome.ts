// Whether a request gets a Saved music app redirect or the page is decided in saved-music-app.ts.

import type { Bop } from "@boppin/bop";
import { isPreviewBot } from "./bots";
import type { PageOptions } from "./layout";
import { shareDecision } from "./saved-music-app";
import { sharePageOptions } from "./share";
import { visitorCountry } from "./visitor-country";

/** Pure, so warm-up can run it. */
export function shareOutcome(request: Request, url: URL, bop: Bop, looking: boolean): Response | PageOptions {
  const decision = shareDecision(request, url, bop);
  if (decision instanceof Response) return decision;
  // A Preview bot's country is its data centre's.
  const country = isPreviewBot(request.headers.get("User-Agent")) ? null : visitorCountry(request);
  return sharePageOptions(bop, { origin: url.origin, country, savedMusicAppView: decision, looking });
}
