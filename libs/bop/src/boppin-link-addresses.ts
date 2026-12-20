export const BOPPIN_HOST = "boppin.de";

export const BOP_PAGE_FOLDER = "s";

export const MUSIC_APP_PARAM = "music-app";

export const MADE = "made";

export const SHOW = "show";

export const BROWSER_MEANING = [MUSIC_APP_PARAM, MADE, SHOW] as const;

/** The 10 s are over: the Bop page, never Auto-opened. Not in BROWSER_MEANING, as the claims keep it. */
export const WAITED = "waited";

export function bopPagePath(shareId: string): string {
  return `/${BOP_PAGE_FOLDER}/${shareId}`;
}
