// Whether a request gets a Saved music app redirect or the page is decided in saved-music-app.ts.

import type { Bop } from "@boppin/bop";
import { readerLanguage } from "./accept";
import { isPreviewBot } from "./bots";
import type { PageOptions } from "./layout";
import { bopPageDecision } from "./saved-music-app";
import { bopPageOptions } from "./bop-page";
import { readerCountry } from "./reader-country";

/** Pure, so warm-up can run it. */
export function bopPageOutcome(request: Request, url: URL, bop: Bop, looking: boolean): Response | PageOptions {
  const decision = bopPageDecision(request, url, bop);
  if (decision instanceof Response) return decision;
  // A Preview bot's country is its data centre's.
  const country = isPreviewBot(request.headers.get("User-Agent")) ? null : readerCountry(request);
  const language = readerLanguage(request.headers.get("Accept-Language"));
  return bopPageOptions(bop, { origin: url.origin, language, country, savedMusicAppView: decision, looking });
}
