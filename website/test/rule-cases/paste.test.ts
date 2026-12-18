import { expect } from "vitest";
import linkRow from "@boppin/paste/cases/link-row.json";
import longestPaste from "@boppin/paste/cases/longest-paste.json";
import refusalSentences from "@boppin/paste/cases/refusal-sentences.json";
import songSearchLetters from "@boppin/paste/cases/song-search-letters.json";
import type { Language } from "@boppin/texts/website";
import { pasteBoxData } from "../../src/paste-box";
import { PASTE_BOX_RULES, type Arrived } from "../../src/paste-box-rules";
import { SUGGESTION_RULES } from "../../src/suggestion-rules";
import { suggestionsData } from "../../src/suggestions";
import { RULES } from "../../src/look";
import { WAIT_RULES } from "../../src/wait-rules";
import { quoted, eachCase, oneOf, ruleFile } from "./rule-case";

eachCase(
  "the song search's letters (song-search-letters.json)",
  ruleFile(songSearchLetters),
  ({ text, asks }) => `${quoted(text)} → ${asks === null ? "no songs asked for" : `songs asked for ${quoted(asks)}`}`,
  ({ text, asks }) => {
    expect(PASTE_BOX_RULES.songsAskedFor(text)).toBe(asks);
  },
);

eachCase(
  "a link's row (link-row.json)",
  ruleFile(linkRow),
  ({ text, arrived, then }) => `${quoted(text)} ${arrived} → ${then}`,
  ({ text, arrived, then }) => {
    expect(PASTE_BOX_RULES.onArrival(text, oneOf(["typed", "pasted"], arrived))).toBe(then);
  },
);

const WRITTEN_HERE: Record<string, (language: Language) => string | undefined> = {
  musicAppNotAnswering: (language) => pasteBoxData(language)["give-up"],
  songSearchShort: (language) => suggestionsData(language)["note-short"],
  songSearchLimit: (language) => suggestionsData(language)["note-limit"],
  songSearchDown: (language) => suggestionsData(language)["note-down"],
};

// The other sentences stand in the Suggestions, which have no Try again.
const GIVEN_UP = WAIT_RULES.clock(
  WAIT_RULES.start(WAIT_RULES.atRest(""), 0, "a paste", "a paste", null),
  RULES.giveUp,
).note;

eachCase(
  "the refusal sentences (refusal-sentences.json)",
  ruleFile(refusalSentences),
  ({ code, on, en }) => `${code} on ${on} → ${quoted(en)}`,
  ({ code, canRetry, en, de }) => {
    expect({ en: WRITTEN_HERE[code]?.("en"), de: WRITTEN_HERE[code]?.("de") }).toEqual({ en, de });
    expect(code === GIVEN_UP?.says ? GIVEN_UP.tryAgain : canRetry).toBe(canRetry);
  },
);

eachCase(
  "the longest paste (longest-paste.json)",
  ruleFile(longestPaste),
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
    else if (SUGGESTION_RULES.shows(entered.suggestions) === "nothing" && entered.ask === null && entered.bops === null)
      outcome = "nothing";
    expect(outcome).toBe(then);
  },
);
