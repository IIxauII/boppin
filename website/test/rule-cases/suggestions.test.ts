import { expect } from "vitest";
import suggestions from "@boppin/paste/cases/suggestions.json";
import { PASTE_BOX_RULES, type Arrived } from "../../src/rules/paste-box-rules";
import { MUSIC_APP_NOT_ANSWERING } from "../../src/rules/read-answers";
import { SUGGESTION_RULES, type SongSearchAnswer, type Step, type Suggestions } from "../../src/rules/suggestion-rules";
import { WAIT_RULES, type Wait } from "../../src/rules/wait-rules";
import { quoted, eachCase, oneOf, REASON, ruleFile } from "./rule-case";

const refusal = (code: string): SongSearchAnswer => ({ code, values: {}, canRetry: true, pasteInstead: null });

const ANSWERS: Readonly<Record<string, SongSearchAnswer>> = {
  songs: "songs",
  "no songs": "no songs",
  "no answer": "no answer",
  "a link": "link",
  "an ISRC": "isrc",
  "the Visitor limit": refusal("songSearchLimit"),
  "a Song search that is down": refusal("songSearchDown"),
  "an answer that can't be read": MUSIC_APP_NOT_ANSWERING,
};

type SuggestionsStep = { readonly comes: string; readonly text?: string; readonly to?: number };
const stepSays = ({ comes, text, to }: SuggestionsStep): string =>
  `${comes}${text === undefined ? "" : ` ${quoted(text)}`}${to === undefined ? "" : ` to search ${to}`}`;

interface At {
  readonly shown: Suggestions;
  readonly wait: Wait;
  readonly asked: readonly string[];
  readonly bops: readonly string[];
}

const bop = (at: At, text: string): At => ({
  ...at,
  shown: SUGGESTION_RULES.closed(at.shown.box),
  wait: WAIT_RULES.start(at.wait, 0, at.shown.box, text, null),
  bops: [...at.bops, text],
});

function pick(at: At): At {
  const picked = at.shown.holds === "songs" ? "the first song" : at.shown.rowsFor;
  if (picked === null) throw new Error("nothing to pick");
  return bop(at, picked);
}

function after(at: At, { suggestions: shown, ask, bops }: Step): At {
  const wait = bops === "the box" ? at.wait : WAIT_RULES.changed(at.wait, shown.box);
  const next = { ...at, shown, wait, asked: ask === null ? at.asked : [...at.asked, ask] };
  if (bops === "the row") return pick(next);
  return bops === "the box" ? bop(next, shown.box) : next;
}

const STEPS: Readonly<Record<string, (at: At) => At>> = {
  "the pause": (at) => after(at, SUGGESTION_RULES.paused(at.shown)),
  Enter: (at) => after(at, SUGGESTION_RULES.enter(at.shown, WAIT_RULES.shows(at.wait).note !== null)),
  "a pick": pick,
  "a refusal": (at) => ({
    ...at,
    wait: WAIT_RULES.answer(at.wait, at.wait.wait, 0, { refused: REASON, canRetry: false }),
  }),
  Escape: (at) => ({ ...at, shown: SUGGESTION_RULES.escape(at.shown) }),
  "the clear button": (at) => ({
    ...at,
    shown: SUGGESTION_RULES.closed(""),
    wait: WAIT_RULES.changed(at.wait, ""),
  }),
  "getting the focus": (at) => ({ ...at, shown: SUGGESTION_RULES.focused(at.shown) }),
  "losing the focus": (at) => at,
  "most of the pause": (at) => at,
};

function arrives(at: At, text: string, arrived: Arrived): At {
  const next = {
    ...at,
    shown: SUGGESTION_RULES.arrived(at.shown, text, arrived),
    wait: WAIT_RULES.changed(at.wait, text),
  };
  return PASTE_BOX_RULES.onArrival(text, arrived) === "bop" ? bop(next, text) : next;
}

function answered(at: At, answer: SongSearchAnswer, to: number): At {
  const words = at.asked[to - 1];
  if (words === undefined) throw new Error("nothing asked to answer");
  return { ...at, shown: SUGGESTION_RULES.answered(at.shown, words, answer) };
}

function comesNext(at: At, { comes, text, to }: SuggestionsStep): At {
  if (text !== undefined) return arrives(at, text, oneOf(["typed", "pasted"], comes));
  const answer = ANSWERS[comes];
  if (answer !== undefined) return answered(at, answer, to ?? at.asked.length);
  const step = STEPS[comes];
  if (step === undefined) throw new Error(`no step ${comes}`);
  return step(at);
}

eachCase(
  "the Suggestions (suggestions.json)",
  ruleFile(suggestions),
  ({ then, shows, note }) =>
    `${then.map((step) => stepSays(step)).join(", ")} → shows ${shows}${note === null ? "" : ", the note"}`,
  ({ then, ...holds }) => {
    let at: At = { shown: SUGGESTION_RULES.closed(""), wait: WAIT_RULES.atRest(""), asked: [], bops: [] };
    const steps: readonly SuggestionsStep[] = then;
    for (const step of steps) at = comesNext(at, step);
    const shows = SUGGESTION_RULES.shows(at.shown);
    expect({
      shows: typeof shows === "string" ? shows : shows.code,
      note: WAIT_RULES.shows(at.wait).note === null ? null : REASON,
      box: at.shown.box,
      asked: at.asked,
      bops: at.bops,
    }).toEqual(holds);
  },
);
