import { isRealMatch, type AppLink } from "./bop";

/** A real link as a share page swaps it in: which App, and where it opens. */
export type LiveLink = Pick<AppLink, "provider" | "url">;

/** Only the real links. */
export function liveLinks(links: readonly AppLink[]): LiveLink[] {
  return links.filter((link) => isRealMatch(link.match)).map(({ provider, url }) => ({ provider, url }));
}

/** What `/s/<id>/links` answers a share page that comes back from the background. */
export interface LinksAnswer {
  links: LiveLink[];
}

/** What a share page's socket gets, as JSON. */
export type LiveMessage = ({ type: "snapshot" | "link" } & LinksAnswer) | { type: "done" };

/**
 * A paste's request lives up to 30 s after its answer; the lock outlasts it a little. A share page
 * listens that long from loading.
 */
export const LOOK_LOCK_MS = 35 * 1000;
