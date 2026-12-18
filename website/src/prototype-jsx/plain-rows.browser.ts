// PROTOTYPE for #482, not production: the same rows by plain DOM calls, to compare the size with.
import type { SongRow } from "@boppin/paste";
import { MEASURES } from "../look";

function span(className: string, text: string): HTMLSpanElement {
  const made = document.createElement("span");
  made.className = className;
  made.textContent = text;
  return made;
}

function cover(url: string | null): HTMLElement {
  if (url === null) return span("song-cover drawn", "");
  const made = new Image(MEASURES.suggestionCover, MEASURES.suggestionCover);
  made.className = "song-cover";
  made.alt = "";
  made.referrerPolicy = "no-referrer";
  made.src = url;
  return made;
}

window.drawRows = (list, rows: readonly SongRow[]) => {
  list.replaceChildren(
    ...rows.map((row, at) => {
      const made = document.createElement("li");
      made.className = "song";
      made.role = "option";
      made.id = `suggest-${at}`;
      made.ariaSelected = "false";
      made.dataset.link = row.link;
      const text = span("song-text", "");
      text.append(span("song-title", row.title), span("song-artist", row.artist));
      if (row.album !== null) text.append(span("song-album", row.album));
      made.append(cover(row.cover), text);
      return made;
    }),
  );
};
