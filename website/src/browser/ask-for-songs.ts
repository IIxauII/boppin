import { PASTE_HEADER, SUGGESTION_ROWS_ENDPOINT } from "../rules/endpoints";
import type { SuggestionsAnswer } from "../rules/suggestion-rules";

interface SongsAnswer {
  readonly kind: SuggestionsAnswer;
  readonly markup: string;
}

function hasRows(markup: string): boolean {
  const rows = document.createElement("template");
  rows.innerHTML = markup;
  return rows.content.querySelector("[role=option]") !== null;
}

function withoutRows(response: Response): SuggestionsAnswer | null {
  if (response.status === 429) return "limit";
  if (response.status === 503) return "down";
  if (!response.ok) return "no answer";
  return response.headers.has(PASTE_HEADER) ? "paste" : null;
}

export async function askForSongs(words: string, signal: AbortSignal): Promise<SongsAnswer> {
  try {
    const body = new URLSearchParams({ q: words });
    const response = await fetch(SUGGESTION_ROWS_ENDPOINT, { method: "POST", body, signal });
    const kind = withoutRows(response);
    if (kind !== null) return { kind, markup: "" };
    const markup = await response.text();
    return { kind: hasRows(markup) ? "songs" : "no songs", markup };
  } catch {
    return { kind: "no answer", markup: "" };
  }
}
