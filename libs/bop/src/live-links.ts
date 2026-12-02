import { isRealMatch, type MusicAppLink } from "./bop";

/** A real link as a bop page swaps it in: which music app, and where it opens. */
export type LiveLink = Pick<MusicAppLink, "musicApp" | "url">;

/** Only the real links. */
export function liveLinks(links: readonly MusicAppLink[]): LiveLink[] {
  return links.filter((link) => isRealMatch(link.match)).map(({ musicApp, url }) => ({ musicApp, url }));
}

/** What a bop page's links endpoint answers it when it comes back from the background. */
export interface LinksAnswer {
  links: LiveLink[];
}

/** What a bop page's socket gets, as JSON. */
export type LiveMessage = ({ type: "snapshot" | "link" } & LinksAnswer) | { type: "done" };

/** Who listens on a bop's socket: a bop page, or a boppin app at `GET /api/v1/bops/<id>/live`. */
export type LiveListener = "bopPage" | "app";

/** What a boppin app's socket gets, as JSON: each music app named by `id`, as in a bop answer. */
export type AppLiveMessage = { type: "snapshot" | "link"; links: { id: MusicAppLink["musicApp"]; url: string }[] } | { type: "done" };

/** The message as the listener reads it. */
export function liveMessageText(message: LiveMessage, listener: LiveListener): string {
  if (listener === "bopPage" || message.type === "done") return JSON.stringify(message);
  const forApp: AppLiveMessage = { type: message.type, links: message.links.map(({ musicApp, url }) => ({ id: musicApp, url })) };
  return JSON.stringify(forApp);
}

/**
 * A paste's request lives up to 30 s after its answer; the lock outlasts it a little. A bop page
 * listens that long from loading.
 */
export const LOOK_LOCK_MS = 35 * 1000;
