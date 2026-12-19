import { countryOrder, MUSIC_APPS_SHOWN, type Country, type MusicAppId } from "@boppin/catalog";

export function musicAppsToShow<Id extends string>(
  workerOrder: readonly Id[],
  savedMusicApp: string | null,
  shown: number,
): { shows: Id[]; moreApps: Id[] } {
  const saved = workerOrder.filter((musicApp) => musicApp === savedMusicApp);
  const order = [...saved, ...workerOrder.filter((musicApp) => musicApp !== savedMusicApp)];
  return { shows: order.slice(0, shown), moreApps: order.slice(shown) };
}

const MARKS_ON_MORE_APPS = 4;
// TIDAL's Design Guidelines forbid overlapping its diamond.
const NEVER_STACKED: ReadonlySet<string> = new Set(["tidal"]);

export function marksOnMoreApps<Id extends string>(moreApps: readonly Id[]): Id[] {
  return moreApps.filter((musicApp) => !NEVER_STACKED.has(musicApp)).slice(0, MARKS_ON_MORE_APPS);
}

export interface Reader {
  readonly country: Country | null;
  readonly savedMusicApp: MusicAppId | null;
}

/** Whether a link is real doesn't count, so a search link keeps its place when its real link is found. */
export function inReaderOrder<T extends { musicApp: MusicAppId }>(
  links: readonly T[],
  { country, savedMusicApp }: Reader,
): { shown: T[]; more: T[] } {
  const known = countryOrder(country);
  const linked = links.map((link) => link.musicApp);
  const workerOrder = [
    ...new Set([
      // A stored link can be for a music app the Catalog no longer holds.
      ...linked.filter((musicApp) => !known.includes(musicApp)),
      ...known.filter((musicApp) => linked.includes(musicApp)),
    ]),
  ];
  const { shows, moreApps } = musicAppsToShow(workerOrder, savedMusicApp, MUSIC_APPS_SHOWN);
  const linksOf = (ids: readonly MusicAppId[]): T[] =>
    ids.flatMap((musicApp) => links.filter((link) => link.musicApp === musicApp));
  return { shown: linksOf(shows), more: linksOf(moreApps) };
}
