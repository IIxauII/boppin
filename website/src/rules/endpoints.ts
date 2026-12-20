export const PASTE_ENDPOINT = "/api/v1/paste";
export const SUGGESTION_ROWS_ENDPOINT = "/api/v1/suggestion-rows";

export function liveEndpoint(id: string): string {
  return `/api/v1/bop-pages/${id}/live`;
}

export function linksEndpoint(id: string): string {
  return `/api/v1/bop-pages/${id}/links`;
}
