// PROTOTYPE for #482, not production: what the browser would run to draw the rows from JSON.
import type { SongRow } from "@boppin/paste";
import { render } from "hono/jsx/dom";
import { SuggestionRows } from "./suggestion-row";

declare global {
  interface Window {
    drawRows: (list: HTMLElement, rows: readonly SongRow[]) => void;
  }
}

window.drawRows = (list, rows) => {
  render(<SuggestionRows rows={rows} />, list);
};
