export const BOPPIN_HOST = "boppin.de";

export const BOP_PAGE_FOLDER = "s";

export const BOP_PAGE_ENDPOINT_NAMES = ["live", "links"] as const;

export const MUSIC_APP_PARAM = "music-app";

export const MADE = "made";

export const SHOW = "show";

export const BROWSER_MEANING = [MUSIC_APP_PARAM, MADE, SHOW] as const;

export function bopPagePath(shareId: string): string {
  return `/${BOP_PAGE_FOLDER}/${shareId}`;
}
