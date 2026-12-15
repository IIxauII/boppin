// What a boppin link address is made of, and so what the boppin apps claim (cases/boppin-link-addresses.json).
// `mise run //libs/bop:addresses` writes these names into Apple's claim file, the Android manifest's claim and
// the boppin apps' own Swift and Kotlin: a change here is written there.

export const BOPPIN_HOST = "boppin.de";

/** A bop page is at `/s/<share ID>`. */
export const BOP_PAGE_FOLDER = "s";

/** What follows `/s/<share ID>/` for a bop page's Live links and its links as JSON: the browser's, never claimed. */
export const BOP_PAGE_ENDPOINT_NAMES = ["live", "links"] as const;

/** Saves the named music app as the Saved music app, from the bop page or Settings. */
export const MUSIC_APP_PARAM = "music-app";

/** Marks the Maker's arrival. It holds back Auto-open, as `show` does, and changes nothing else. */
export const MADE = "made";

/** Shows the bop page without Auto-opening. */
export const SHOW = "show";

/**
 * The query items that give a bop page's address its meaning in the browser, once one of an item's values isn't empty:
 * such an address is never Auto-opened, and the claims leave it to the browser where they can.
 */
export const BROWSER_MEANING = [MUSIC_APP_PARAM, MADE, SHOW] as const;

export function bopPagePath(shareId: string): string {
  return `/${BOP_PAGE_FOLDER}/${shareId}`;
}

/** Apple's claim can't leave out an item whose value is empty without leaving out every address, so no build reads one. */
export function hasBrowserMeaning(query: URLSearchParams, name: (typeof BROWSER_MEANING)[number]): boolean {
  return query.getAll(name).some((value) => value !== "");
}
