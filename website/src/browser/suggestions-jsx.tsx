// PROTOTYPE for #483: the Suggestions drawn with Hono's browser JSX, from rows sent as data.
import type { SongRow } from "@boppin/paste";
import { createRoot } from "hono/jsx/dom/client";
import { flushSync, useState } from "hono/jsx/dom";
import { COVER_RULES } from "../cover-rules";
import { PASTE_HEADER, SUGGESTION_ROWS_ENDPOINT } from "../endpoints";
import { MEASURES, TIMES } from "../look";
import { SongRowView } from "../song-row";
import { SUGGESTION_RULES, type Holds, type Suggestions, type SuggestionsAnswer } from "../suggestion-rules";
import { tryCoverAgain } from "./cover-retry";
import { pageSays } from "./page-says";
import type { ByTheBox, PasteBox } from "./paste-box";
import { reveal, scrollToRow } from "./suggestions-place";
import { widePage } from "./wide-page";

interface Rows {
  readonly kind: SuggestionsAnswer;
  readonly songs: readonly SongRow[];
}

async function askForRows(words: string, signal: AbortSignal): Promise<Rows> {
  const none = (kind: SuggestionsAnswer): Rows => ({ kind, songs: [] });
  try {
    const response = await fetch(SUGGESTION_ROWS_ENDPOINT, {
      method: "POST",
      body: new URLSearchParams({ q: words }),
      signal,
    });
    if (response.status === 429) return none("limit");
    if (response.status === 503) return none("down");
    if (!response.ok) return none("no answer");
    if (response.headers.has(PASTE_HEADER)) return none("paste");
    const songs = (await response.json()) as SongRow[];
    return { kind: songs.length > 0 ? "songs" : "no songs", songs };
  } catch {
    return none("no answer");
  }
}

function SongCover({ src }: { readonly src: string | null }) {
  const [tried, setTried] = useState(() => COVER_RULES.start("Suggestion", src !== null));
  const drawn = tried.shows === "the drawn record";
  if (src === null || (drawn && tried.nextTryAt === null && tried.tries > 0 && tried.tries >= 2))
    return <span class="song-cover drawn" />;
  return (
    <img
      class={drawn ? "song-cover drawn" : "song-cover"}
      src={src}
      alt=""
      width={MEASURES.suggestionCover}
      height={MEASURES.suggestionCover}
      referrerpolicy="no-referrer"
      onLoad={() => setTried(COVER_RULES.loaded)}
      onError={(event: Event) => {
        const cover = event.currentTarget as HTMLImageElement;
        const failed = COVER_RULES.failed(tried, performance.now());
        setTried(failed);
        tryCoverAgain(failed, (again) => {
          setTried(again);
          cover.src = src;
        });
      }}
    />
  );
}

const LinkMark = () => (
  <span class="song-cover link-mark" aria-hidden="true">
    <svg viewBox="0 0 24 24" width="22" height="22">
      <path
        d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>
  </span>
);

const NOTES: Partial<Record<Holds, string>> = {
  songSearchFinding: "note-finding",
  songSearchNone: "note-none",
  songSearchShort: "note-short",
  songSearchEmpty: "note-empty",
  songSearchLimit: "note-limit",
  songSearchDown: "note-down",
};

interface Shown {
  readonly rows: readonly SongRow[];
  readonly on: number;
  readonly suggested: Suggestions;
  readonly again: boolean;
}

const noteOf = (holds: Holds) => (NOTES[holds] === undefined ? "" : pageSays(NOTES[holds]));

function Panel({
  shown: { rows, on, suggested, again },
  pick,
  point,
}: {
  readonly shown: Shown;
  readonly pick: (row: SongRow) => void;
  readonly point: (at: number) => void;
}) {
  const { holds, rowsFor } = suggested;
  const says = noteOf(holds);
  const link = holds === "link row" || holds === "isrc row";
  return (
    <>
      <div
        class="suggest"
        hidden={SUGGESTION_RULES.shows(suggested) === "nothing"}
        data-words={rowsFor}
        // Keeps the focus, and a phone's keyboard, in the field when a Suggestion is pressed.
        onMouseDown={(event: Event) => event.preventDefault()}
      >
        <ul role="listbox" id="suggest" aria-label={pageSays("list-label")}>
          {rows.map((song, at) => (
            <SongRowView
              key={song.link}
              id={link ? "suggest-link" : `suggest-${at}`}
              song={song}
              on={at === on}
              onClick={() => pick(song)}
              onMouseOver={() => point(at)}
            >
              {link ? <LinkMark /> : <SongCover src={song.cover} />}
            </SongRowView>
          ))}
        </ul>
        <p class={holds === "songSearchFinding" ? "note finding" : "note"} aria-hidden="true" hidden={says === ""}>
          {says}
        </p>
      </div>
      <p class="sr-only suggest-status" role="status">
        {again ? `${says}\xa0` : says}
      </p>
    </>
  );
}

export function startSuggestions(form: HTMLFormElement, convert: PasteBox["convert"]): ByTheBox {
  const input = form.elements.namedItem("url") as HTMLInputElement;
  let shown: Shown = { rows: [], on: -1, suggested: SUGGESTION_RULES.closed(input.value), again: false };
  let timer = 0;
  let pending: { readonly words: string; readonly call: AbortController } | null = null;

  const host = document.createElement("div");
  host.style.display = "contents";
  form.append(host);
  const root = createRoot(host);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", "suggest");

  function draw(next: Partial<Shown>): void {
    shown = { ...shown, ...next };
    const { rows, on, suggested } = shown;
    flushSync(() => root.render(<Panel shown={shown} pick={pick} point={(at) => draw({ on: at })} />));
    const panel = host.querySelector<HTMLElement>(".suggest");
    const open = SUGGESTION_RULES.shows(suggested) !== "nothing";
    input.setAttribute("aria-expanded", open && rows.length > 0 ? "true" : "false");
    const row = panel?.querySelector<HTMLElement>(".on");
    if (row) input.setAttribute("aria-activedescendant", row.id);
    else input.removeAttribute("aria-activedescendant");
    if (!panel || !open) return;
    reveal(panel, input);
    if (row && on >= 0) scrollToRow(panel, row);
  }

  function rowsOf({ holds, rowsFor }: Suggestions, songs: readonly SongRow[]): readonly SongRow[] {
    if (holds === "songs") return songs;
    if (holds !== "link row" && holds !== "isrc row") return [];
    const title = pageSays(holds === "link row" ? "link-row" : "isrc-row");
    return [{ link: rowsFor ?? "", title, artist: rowsFor ?? "", album: null, cover: null }];
  }

  function move(suggested: Suggestions, keystroke = false, songs = shown.rows): void {
    if (!suggested.pausing || keystroke) clearTimeout(timer);
    if (suggested.pausing && keystroke)
      timer = window.setTimeout(() => {
        const step = SUGGESTION_RULES.paused(shown.suggested);
        move(step.suggestions);
        if (step.ask !== null) void ask(step.ask);
      }, TIMES.suggestionsPause);
    if (pending && pending.words !== suggested.asking) {
      pending.call.abort();
      pending = null;
    }
    const rows = rowsOf(suggested, songs);
    const open = SUGGESTION_RULES.shows(suggested) !== "nothing";
    const same = rows[0]?.link === shown.rows[0]?.link;
    const on = !open || rows.length === 0 ? -1 : same ? Math.max(0, shown.on) : 0;
    draw({ suggested, rows, on, again: false });
  }

  async function ask(words: string): Promise<void> {
    const call = new AbortController();
    pending = { words, call };
    const { kind, songs } = await askForRows(words, call.signal);
    if (pending?.call !== call) return;
    pending = null;
    move(SUGGESTION_RULES.answered(shown.suggested, words, kind), false, kind === "songs" ? songs : shown.rows);
  }

  const close = () => move(SUGGESTION_RULES.closed(input.value));

  function pick(row: SongRow): void {
    close();
    convert(row.link, row.cover);
  }

  function enter(noteShows: boolean): void {
    input.focus();
    // The browser may have put text back on back/forward with no input event.
    if (shown.suggested.box !== input.value) shown = { ...shown, suggested: SUGGESTION_RULES.closed(input.value) };
    const before = { says: noteOf(SUGGESTION_RULES.shows(shown.suggested)), again: shown.again };
    const step = SUGGESTION_RULES.enter(shown.suggested, noteShows);
    move(step.suggestions);
    // A status region is read out only when its text changes, so the same note again gets a space.
    if (before.says !== "" && noteOf(SUGGESTION_RULES.shows(shown.suggested)) === before.says) draw({ again: !before.again });
    if (step.ask !== null) void ask(step.ask);
    const row = shown.rows[shown.on];
    if (step.picks && row) pick(row);
  }

  window.visualViewport?.addEventListener("resize", () => {
    const panel = host.querySelector<HTMLElement>(".suggest");
    if (panel && !panel.hidden) reveal(panel, input);
  });
  input.addEventListener("input", (event) => {
    if (input.readOnly) {
      close();
      return;
    }
    const pasted = (event as InputEvent).inputType === "insertFromPaste";
    move(SUGGESTION_RULES.arrived(shown.suggested, input.value, pasted ? "pasted" : "typed"), true);
  });
  // No focusout on purpose: the Suggestions stay open when the box loses the focus.
  input.addEventListener("focusin", () => move(SUGGESTION_RULES.focused(shown.suggested)));
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const { rows, on, suggested } = shown;
    const open = SUGGESTION_RULES.shows(suggested) !== "nothing";
    if (event.key === "Escape" && open) {
      event.preventDefault();
      move(SUGGESTION_RULES.escape(suggested));
      return;
    }
    if (rows.length === 0 || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
    event.preventDefault();
    if (!open) {
      move(SUGGESTION_RULES.focused(suggested));
      return;
    }
    // On the phone's pick the rows are drawn upward from the box, so the keys turn round.
    const step = (event.key === "ArrowDown") === widePage.matches ? 1 : -1;
    draw({ on: (on + step + rows.length) % rows.length });
  });

  draw({});
  return { enter, close };
}
