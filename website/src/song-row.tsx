import type { SongRow } from "@boppin/paste";
import type { Child } from "hono/jsx";

/** One Suggestion, drawn by the server or the browser; `children` is its cover. */
export function SongRowView({
  id,
  song,
  on,
  children,
  ...events
}: {
  readonly id: string;
  readonly song: Pick<SongRow, "link" | "title" | "artist" | "album">;
  readonly on: boolean;
  readonly children?: Child;
  /** The browser's alone: the server draws no listeners. */
  readonly onClick?: () => void;
  readonly onMouseOver?: () => void;
}) {
  return (
    <li
      class={on ? "song on" : "song"}
      role="option"
      id={id}
      aria-selected={on ? "true" : "false"}
      data-link={song.link}
      {...events}
    >
      {children}
      <span class="song-text">
        <span class="song-title">{song.title}</span>
        <span class="song-artist">{song.artist}</span>
        {song.album === null ? null : <span class="song-album">{song.album}</span>}
      </span>
    </li>
  );
}
