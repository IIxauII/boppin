export const BOPS_ENDPOINT = "/api/v1/bops";
export const SUGGESTIONS_ENDPOINT = "/api/v1/suggestions";

export const CHANGE_PATH = "/change";
/** The query item's name, and the value it writes into the cookie. */
export const ASKED = "asked";
export const ASKED_PATH = `${CHANGE_PATH}?${ASKED}=1`;

export function bopEndpoint(id: string): string {
  return `${BOPS_ENDPOINT}/${id}`;
}

export function liveEndpoint(id: string): string {
  return `${bopEndpoint(id)}/live`;
}
