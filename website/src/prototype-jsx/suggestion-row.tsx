// PROTOTYPE for #482, not production: one Suggestion's row for the server and the browser (suggestions.ts).
// It imports no page, style or script, as all it imports goes to the browser too.
import type { SongRow } from "@boppin/paste";
import { MEASURES } from "../look";

type RowProps = { readonly row: SongRow; readonly at: number };

export function SuggestionRow({ row, at }: RowProps) {
  return (
    <li class="song" role="option" id={`suggest-${at}`} aria-selected="false" data-link={row.link}>
      {row.cover === null ? (
        <span class="song-cover drawn"></span>
      ) : (
        <img
          class="song-cover"
          src={row.cover}
          alt=""
          width={MEASURES.suggestionCover}
          height={MEASURES.suggestionCover}
          referrerpolicy="no-referrer"
        />
      )}
      <span class="song-text">
        <span class="song-title">{row.title}</span>
        <span class="song-artist">{row.artist}</span>
        {row.album !== null && <span class="song-album">{row.album}</span>}
      </span>
    </li>
  );
}

export function SuggestionRows({ rows }: { readonly rows: readonly SongRow[] }) {
  return (
    <>
      {rows.map((row, at) => (
        <SuggestionRow key={row.link} row={row} at={at} />
      ))}
    </>
  );
}
