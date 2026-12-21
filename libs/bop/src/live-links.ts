import { RULES } from "@boppin/look/rules";
import type { LiveLink } from "./answers";
import { isRealMatch, type MusicAppLink } from "./bop";

export function liveLinks(links: readonly MusicAppLink[]): LiveLink[] {
  return links.filter((link) => isRealMatch(link.match)).map(({ musicApp, url }) => ({ id: musicApp, url }));
}

export const LOOK_LOCK_MS = RULES.liveLinksFor.value;
