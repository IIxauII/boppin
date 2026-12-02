// The addresses the pages call, versioned per endpoint as the app endpoints are
// (../docs/adr/0003-each-endpoint-is-versioned-on-its-own.md). The Worker also keeps answering
// the unversioned ones (`/api/paste`, `/api/suggest`, `/s/<id>/live`, `/s/<id>/links`): a page
// loaded before a deploy still calls those.

export const PASTE_ENDPOINT = "/api/v1/paste";
export const SUGGESTION_ROWS_ENDPOINT = "/api/v1/suggestion-rows";

/** The bop page's socket, open while a look for its bop runs. */
export function liveEndpoint(id: string): string {
  return `/api/v1/bop-pages/${id}/live`;
}

/** The bop's real links, for a bop page coming back from the background while it listened. */
export function linksEndpoint(id: string): string {
  return `/api/v1/bop-pages/${id}/links`;
}
