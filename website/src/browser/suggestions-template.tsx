// PROTOTYPE for #483: the Suggestions drawn by cloning the server's empty rows and filling in rows sent as data.
import type { SongRow } from "@boppin/paste";
import { COVER_RULES, type Cover } from "../cover-rules";
import { PASTE_HEADER, SUGGESTION_ROWS_ENDPOINT } from "../endpoints";
import { TIMES } from "../look";
import { SUGGESTION_RULES, type Holds, type SuggestionsAnswer } from "../suggestion-rules";
import { tryCoverAgain } from "./cover-retry";
import { pageSays } from "./page-says";
import type { ByTheBox, PasteBox } from "./paste-box";
import { reveal, scrollToRow } from "./suggestions-place";
import { widePage } from "./wide-page";

interface Rows {
  readonly kind: SuggestionsAnswer;
  readonly songs: readonly SongRow[];
}

/** An empty row the server drew into the page (src/suggestions.ts). */
function clone(id: "song-row" | "link-row" | "drawn-cover"): HTMLElement {
  const { content } = document.getElementById(id) as HTMLTemplateElement;
  return document.importNode(content, true).firstElementChild as HTMLElement;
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

function songRow({ link, title, artist, album, cover }: SongRow, at: number): HTMLElement {
  const row = clone("song-row");
  row.id = `suggest-${at}`;
  row.dataset.link = link;
  row.querySelector(".song-title")?.replaceChildren(title);
  row.querySelector(".song-artist")?.replaceChildren(artist);
  const albumLine = row.querySelector(".song-album");
  if (album === null) albumLine?.remove();
  else albumLine?.replaceChildren(album);
  const image = row.querySelector<HTMLImageElement>("img.song-cover");
  if (cover === null) image?.replaceWith(clone("drawn-cover"));
  else if (image) image.src = cover;
  return row;
}

function retryCovers(panel: HTMLElement): void {
  const tries = new WeakMap<HTMLImageElement, Cover>();
  const coverOf = (event: Event) =>
    event.target instanceof HTMLImageElement && event.target.matches(".song-cover") ? event.target : null;
  panel.addEventListener(
    "error",
    (event) => {
      const cover = coverOf(event);
      if (!cover) return;
      const tried = COVER_RULES.failed(tries.get(cover) ?? COVER_RULES.start("Suggestion", true), performance.now());
      tries.set(cover, tried);
      const drawn = tried.shows === "the drawn record";
      if (drawn && tried.nextTryAt === null) {
        cover.replaceWith(clone("drawn-cover"));
        return;
      }
      cover.classList.toggle("drawn", drawn);
      tryCoverAgain(tried, (again) => {
        tries.set(cover, again);
        cover.src = cover.getAttribute("src") ?? "";
      });
    },
    true,
  );
  panel.addEventListener("load", (event) => coverOf(event)?.classList.remove("drawn"), true);
}

export function startSuggestions(form: HTMLFormElement, convert: PasteBox["convert"]): ByTheBox {
  const input = form.elements.namedItem("url") as HTMLInputElement;
  const notes: Partial<Record<Holds, string>> = {
    songSearchFinding: pageSays("note-finding"),
    songSearchNone: pageSays("note-none"),
    songSearchShort: pageSays("note-short"),
    songSearchEmpty: pageSays("note-empty"),
    songSearchLimit: pageSays("note-limit"),
    songSearchDown: pageSays("note-down"),
  };
  let suggested = SUGGESTION_RULES.closed(input.value);
  let timer = 0;
  let pending: { readonly words: string; readonly call: AbortController } | null = null;

  // The box's status region reads the note out, as a live region inside the hidden panel might not be read.
  const panel = document.createElement("div");
  panel.className = "suggest";
  panel.hidden = true;
  const list = document.createElement("ul");
  list.id = "suggest";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", pageSays("list-label"));
  const note = document.createElement("p");
  note.className = "note";
  note.setAttribute("aria-hidden", "true");
  note.hidden = true;
  panel.append(list, note);
  const status = document.createElement("p");
  status.className = "sr-only suggest-status";
  status.setAttribute("role", "status");
  form.append(panel, status);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", "suggest");
  input.setAttribute("aria-expanded", "false");

  const rows = () => [...list.querySelectorAll<HTMLElement>("[role=option]")];
  const highlighted = () => list.querySelector<HTMLElement>(".on");

  function highlight(row: HTMLElement | null): void {
    for (const each of rows()) {
      each.classList.toggle("on", each === row);
      each.setAttribute("aria-selected", each === row ? "true" : "false");
    }
    if (!row) {
      input.removeAttribute("aria-activedescendant");
      return;
    }
    input.setAttribute("aria-activedescendant", row.id);
    if (!panel.hidden) scrollToRow(panel, row);
  }

  function setRows(made: readonly Element[], words: string): void {
    list.replaceChildren(...made);
    panel.setAttribute("data-words", words);
    highlight(null);
  }

  function setLinkRow(link: string, says: string): void {
    setRows([clone("link-row")], link);
    const [row] = rows();
    row?.setAttribute("data-link", link);
    row?.querySelector(".song-title")?.replaceChildren(says);
    row?.querySelector(".song-artist")?.replaceChildren(link);
  }

  function draw(): void {
    const { holds, rowsFor } = suggested;
    if (holds === "link row" || holds === "isrc row") {
      if (panel.getAttribute("data-words") !== rowsFor || !list.querySelector("#suggest-link"))
        setLinkRow(rowsFor ?? "", pageSays(holds === "link row" ? "link-row" : "isrc-row"));
    } else if (holds !== "songs" && list.firstChild) {
      list.replaceChildren();
      panel.removeAttribute("data-words");
    }
    const says = notes[holds] ?? "";
    note.textContent = says;
    note.hidden = says === "";
    note.classList.toggle("finding", holds === "songSearchFinding");
    if (status.textContent.trim() !== says) status.textContent = says;

    const open = SUGGESTION_RULES.shows(suggested) !== "nothing";
    const [first] = rows();
    panel.hidden = !open;
    input.setAttribute("aria-expanded", open && first ? "true" : "false");
    if (!open || !first) highlight(null);
    else if (!highlighted()) highlight(first);
    if (open) reveal(panel, input);
  }

  function move(next: typeof suggested, keystroke = false): void {
    suggested = next;
    if (!suggested.pausing || keystroke) clearTimeout(timer);
    if (suggested.pausing && keystroke)
      timer = window.setTimeout(() => {
        const step = SUGGESTION_RULES.paused(suggested);
        move(step.suggestions);
        if (step.ask !== null) void ask(step.ask);
      }, TIMES.suggestionsPause);
    if (pending && pending.words !== suggested.asking) {
      pending.call.abort();
      pending = null;
    }
    draw();
  }

  async function ask(words: string): Promise<void> {
    const call = new AbortController();
    pending = { words, call };
    const { kind, songs } = await askForRows(words, call.signal);
    if (pending?.call !== call) return;
    pending = null;
    const next = SUGGESTION_RULES.answered(suggested, words, kind);
    if (next.holds === "songs" && next.rowsFor === words) setRows(songs.map(songRow), words);
    move(next);
  }

  function close(): void {
    move(SUGGESTION_RULES.closed(input.value));
  }

  function pick(row: HTMLElement): void {
    close();
    convert(row.dataset.link, row.querySelector("img.song-cover")?.getAttribute("src") ?? null);
  }

  // A status region is read out only when its text changes, so the same note again gets a space.
  function sayNoteAgain(before: string): void {
    const text = notes[SUGGESTION_RULES.shows(suggested)];
    if (text && before.trim() === text) status.textContent = before === text ? `${text}\xa0` : text;
  }

  function enter(noteShows: boolean): void {
    input.focus();
    // The browser may have put text back on back/forward with no input event.
    if (suggested.box !== input.value) suggested = SUGGESTION_RULES.closed(input.value);
    const before = status.textContent;
    const step = SUGGESTION_RULES.enter(suggested, noteShows);
    move(step.suggestions);
    sayNoteAgain(before);
    if (step.ask !== null) void ask(step.ask);
    const row = highlighted();
    if (step.picks && row) pick(row);
  }

  const rowOf = (event: Event) => (event.target as Element).closest<HTMLElement>("[role=option]");
  panel.addEventListener("click", (event) => {
    const row = rowOf(event);
    if (row) pick(row);
  });
  // Keeps the focus, and a phone's keyboard, in the field when a Suggestion is pressed.
  panel.addEventListener("mousedown", (event) => event.preventDefault());
  panel.addEventListener("mouseover", (event) => {
    const row = rowOf(event);
    if (row && row !== highlighted()) highlight(row);
  });
  retryCovers(panel);
  window.visualViewport?.addEventListener("resize", () => {
    if (!panel.hidden) reveal(panel, input);
  });

  input.addEventListener("input", (event) => {
    if (input.readOnly) {
      close();
      return;
    }
    const pasted = (event as InputEvent).inputType === "insertFromPaste";
    move(SUGGESTION_RULES.arrived(suggested, input.value, pasted ? "pasted" : "typed"), true);
  });
  // No focusout on purpose: the Suggestions stay open when the box loses the focus.
  input.addEventListener("focusin", () => move(SUGGESTION_RULES.focused(suggested)));
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Escape" && !panel.hidden) {
      event.preventDefault();
      move(SUGGESTION_RULES.escape(suggested));
      return;
    }
    const all = rows();
    if (all.length === 0 || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
    event.preventDefault();
    if (panel.hidden) {
      move(SUGGESTION_RULES.focused(suggested));
      return;
    }
    // On the phone's pick the rows are drawn upward from the box, so the keys turn round.
    const step = (event.key === "ArrowDown") === widePage.matches ? 1 : -1;
    const on = highlighted();
    const from = on ? all.indexOf(on) : step > 0 ? -1 : 0;
    highlight(all[(from + step + all.length) % all.length] ?? null);
  });

  return { enter, close };
}
