import { expect } from "vitest";
import linkRow from "@boppin/paste/cases/link-row.json";
import longestPaste from "@boppin/paste/cases/longest-paste.json";
import refusalSentences from "@boppin/paste/cases/refusal-sentences.json";
import songSearchLetters from "@boppin/paste/cases/song-search-letters.json";
import type { Language } from "@boppin/texts/website";
import { pasteBoxData } from "../../src/paste-box";
import { PASTE_BOX_RULES, type Arrived, type OnArrival } from "../../src/paste-box-rules";
import { SUGGESTION_RULES } from "../../src/suggestion-rules";
import { suggestionsData } from "../../src/suggestions";
import { quoted, eachCase, type Rule } from "./rule-case";

eachCase(
  "the song search's letters (song-search-letters.json)",
  songSearchLetters as Rule<{ text: string; asks: string | null }>,
  ({ text, asks }) => `${quoted(text)} → ${asks === null ? "no songs asked for" : `songs asked for ${quoted(asks)}`}`,
  ({ text, asks }) => {
    expect(PASTE_BOX_RULES.songsAskedFor(text)).toBe(asks);
  },
);

eachCase(
  "a link's row (link-row.json)",
  linkRow as Rule<{ text: string; arrived: Arrived; then: OnArrival }>,
  ({ text, arrived, then }) => `${quoted(text)} ${arrived} → ${then}`,
  ({ text, arrived, then }) => {
    expect(PASTE_BOX_RULES.onArrival(text, arrived)).toBe(then);
  },
);

// boppin.de writes these sentences itself, from the texts the page carries: the Worker writes the rest.
const WRITTEN_HERE: Record<string, (language: Language) => string | undefined> = {
  musicAppNotAnswering: (language) => pasteBoxData(language)["give-up"],
  songSearchShort: (language) => suggestionsData(language)["note-short"],
  songSearchLimit: (language) => suggestionsData(language)["note-limit"],
  songSearchDown: (language) => suggestionsData(language)["note-down"],
};

eachCase(
  "the refusal sentences (refusal-sentences.json)",
  refusalSentences as Rule<{ code: string; on: string; en: string; de: string }>,
  ({ code, on, en }) => `${code} on ${on} → ${quoted(en)}`,
  ({ code, en, de }) => {
    expect({ en: WRITTEN_HERE[code]?.("en"), de: WRITTEN_HERE[code]?.("de") }).toEqual({ en, de });
  },
);

eachCase(
  "the longest paste (longest-paste.json)",
  longestPaste as Rule<{
    via: "paste" | "typing" | "share" | "the Worker";
    text: string;
    paddedTo: number | null;
    then: string;
  }>,
  ({ via, text, paddedTo, then }) =>
    `${via} of ${quoted(text)}${paddedTo === null ? "" : ` padded to ${paddedTo}`} → ${then}`,
  ({ via, text, paddedTo, then }) => {
    const box = paddedTo === null ? text : text.padEnd(paddedTo, "x");
    const arrived: Arrived = via === "paste" ? "pasted" : "typed";
    const paused = SUGGESTION_RULES.paused(SUGGESTION_RULES.arrived(SUGGESTION_RULES.closed(""), box, arrived));
    const entered = SUGGESTION_RULES.enter(paused.suggestions, false);
    let outcome = "something shows";
    if (PASTE_BOX_RULES.onArrival(box, arrived) === "bop") outcome = "a wait";
    else if (paused.ask !== null) outcome = "Suggestions asked for";
    else if (SUGGESTION_RULES.shows(entered.suggestions) === "nothing" && entered.ask === null && !entered.picks)
      outcome = "nothing";
    expect(outcome).toBe(then);
  },
);
