import { countryOrder, MUSIC_APPS_SHOWN, type Country, type MusicAppId } from "@boppin/catalog";

/**
 * The rule boppin.de shares with the boppin apps, pinned by libs/catalog/cases/: the Saved music app
 * to the front of the Worker's order, then cut after `shown`.
 */
export function musicAppsToShow<Id extends string>(workerOrder: readonly Id[], savedMusicApp: string | null, shown: number): { shows: Id[]; moreApps: Id[] } {
  const saved = workerOrder.filter((musicApp) => musicApp === savedMusicApp);
  const order = [...saved, ...workerOrder.filter((musicApp) => musicApp !== savedMusicApp)];
  return { shows: order.slice(0, shown), moreApps: order.slice(shown) };
}

/** Whose bop page it is: where they are, and their Saved music app. */
export interface Reader {
  country: Country | null;
  savedMusicApp: MusicAppId | null;
}

/**
 * A bop's links as its page lists them, cut where "More apps" starts. A link's match doesn't count,
 * so a search link keeps its place when its real link is found.
 */
export function inReaderOrder<T extends { musicApp: MusicAppId }>(links: readonly T[], { country, savedMusicApp }: Reader): { shown: T[]; more: T[] } {
  const workerOrder = countryOrder(country).filter((musicApp) => links.some((link) => link.musicApp === musicApp));
  const { shows, moreApps } = musicAppsToShow(workerOrder, savedMusicApp, MUSIC_APPS_SHOWN);
  const linksOf = (ids: readonly MusicAppId[]): T[] => ids.flatMap((musicApp) => links.filter((link) => link.musicApp === musicApp));
  return { shown: linksOf(shows), more: linksOf(moreApps) };
}
