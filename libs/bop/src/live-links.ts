import { RULES } from "@boppin/look/rules";
import { isRealMatch, type MusicAppLink } from "./bop";

export type LiveLink = Pick<MusicAppLink, "musicApp" | "url">;

export function liveLinks(links: readonly MusicAppLink[]): LiveLink[] {
  return links.filter((link) => isRealMatch(link.match)).map(({ musicApp, url }) => ({ musicApp, url }));
}

export interface LinksAnswer {
  readonly links: readonly LiveLink[];
}

export type LiveMessage = ({ readonly type: "snapshot" | "link" } & LinksAnswer) | { readonly type: "done" };

export const LOOK_LOCK_MS = RULES.liveLinksFor.value;
