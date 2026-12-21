export const PASTE_ENDPOINT = "/api/v1/paste";
export const SUGGESTION_ROWS_ENDPOINT = "/api/v1/suggestion-rows";

// Only the server can tell a bare host and path that is a link (deezer.com/track/1) from words (example.com/song).
export const PASTE_HEADER = "X-Boppin-Paste";

export const CHANGE_PATH = "/change";
/** The query item's name, and the value it writes into the cookie. */
export const ASKED = "asked";
export const ASKED_PATH = `${CHANGE_PATH}?${ASKED}=1`;

export function liveEndpoint(id: string): string {
  return `/api/v1/bop-pages/${id}/live`;
}

export function linksEndpoint(id: string): string {
  return `/api/v1/bop-pages/${id}/links`;
}
