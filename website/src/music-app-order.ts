import { countryOrder, MUSIC_APPS_SHOWN, type Country, type MusicAppId } from "@boppin/catalog";

/** The rule boppin.de shares with the boppin apps, pinned by `@boppin/catalog/cases/`. */
export function musicAppsToShow<Id extends string>(
  workerOrder: readonly Id[],
  savedMusicApp: string | null,
  shown: number,
): { shows: Id[]; moreApps: Id[] } {
  const saved = workerOrder.filter((musicApp) => musicApp === savedMusicApp);
  const order = [...saved, ...workerOrder.filter((musicApp) => musicApp !== savedMusicApp)];
  return { shows: order.slice(0, shown), moreApps: order.slice(shown) };
}

/** Whose bop page it is: where they are, and their Saved music app. */
export interface Reader {
  readonly country: Country | null;
  readonly savedMusicApp: MusicAppId | null;
}

/**
 * A bop's links as its page lists them, cut where "More apps" starts. Whether a link is real doesn't
 * count, so a search link keeps its place when its real link is found. A stored link for a music app
 * the Catalog no longer holds goes first, as it always has.
 */
export function inReaderOrder<T extends { musicApp: MusicAppId }>(
  links: readonly T[],
  { country, savedMusicApp }: Reader,
): { shown: T[]; more: T[] } {
  const known = countryOrder(country);
  const linked = links.map((link) => link.musicApp);
  const workerOrder = [
    ...new Set([
      ...linked.filter((musicApp) => !known.includes(musicApp)),
      ...known.filter((musicApp) => linked.includes(musicApp)),
    ]),
  ];
  const { shows, moreApps } = musicAppsToShow(workerOrder, savedMusicApp, MUSIC_APPS_SHOWN);
  const linksOf = (ids: readonly MusicAppId[]): T[] =>
    ids.flatMap((musicApp) => links.filter((link) => link.musicApp === musicApp));
  return { shown: linksOf(shows), more: linksOf(moreApps) };
}
