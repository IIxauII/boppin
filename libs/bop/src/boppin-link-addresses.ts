import { SHARE_ID_PATTERN } from "./share-ids.ts";

export const BOPPIN_HOST = "boppin.de";

export const BOP_PAGE_FOLDER = "s";

export const MUSIC_APP_PARAM = "music-app";

export const MADE = "made";

export const SHOW = "show";

export const BROWSER_MEANING = [MUSIC_APP_PARAM, MADE, SHOW] as const;

/** The 10 s are over, but the claims keep sending it to the boppin app, so BROWSER_MEANING leaves it out. */
export const WAITED = "waited";

export const NEVER_AUTO_OPENS = [...BROWSER_MEANING, WAITED] as const;

export function bopPagePath(shareId: string): string {
  if (!SHARE_ID_PATTERN.test(shareId)) throw new RangeError(`invalid share ID: ${shareId}`);
  return `/${BOP_PAGE_FOLDER}/${shareId}`;
}
