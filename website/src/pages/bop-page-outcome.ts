import type { Bop } from "@boppin/bop";
import type { PageOptions } from "../components/layout";
import type { Reader } from "../rules/reader";
import { bopPageDecision } from "../rules/saved-music-app";
import { bopPageOptions } from "./bop-page";

/** Pure, so warm-up can run it. */
export function bopPageOutcome(reader: Reader, url: URL, bop: Bop, looking: boolean): Response | PageOptions {
  const decision = bopPageDecision(reader, url, bop);
  if (decision instanceof Response) return decision;
  // A Preview bot's country is its data centre's.
  const country = reader.previewBot ? null : reader.country;
  return bopPageOptions(bop, {
    origin: url.origin,
    language: reader.language,
    country,
    savedMusicAppView: decision,
    looking,
  });
}
