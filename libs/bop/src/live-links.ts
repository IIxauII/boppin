import { RULES } from "@boppin/look/rules";
import { isRealMatch, type MusicAppLink } from "./bop";

/** A real link as a bop page swaps it in: which music app, and where it opens. */
export type LiveLink = Pick<MusicAppLink, "musicApp" | "url">;

/** Only the real links. */
export function liveLinks(links: readonly MusicAppLink[]): LiveLink[] {
  return links.filter((link) => isRealMatch(link.match)).map(({ musicApp, url }) => ({ musicApp, url }));
}

/** What a bop page's links endpoint answers it when it comes back from the background. */
export interface LinksAnswer {
  readonly links: readonly LiveLink[];
}

/** What a bop page's socket gets, as JSON. */
export type LiveMessage = ({ readonly type: "snapshot" | "link" } & LinksAnswer) | { readonly type: "done" };

export const LOOK_LOCK_MS = RULES.liveLinksFor.value;
