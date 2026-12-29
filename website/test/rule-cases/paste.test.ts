import { expect, it } from "vitest";
import linkRow from "@boppin/paste/cases/link-row.json";
import longestPaste from "@boppin/paste/cases/longest-paste.json";
import readingARefusal from "@boppin/paste/cases/reading-a-refusal.json";
import readingSuggestions from "@boppin/paste/cases/reading-suggestions.json";
import refusalSentences from "@boppin/paste/cases/refusal-sentences.json";
import songSearchLetters from "@boppin/paste/cases/song-search-letters.json";
import { REFUSAL_CODES } from "@boppin/paste";
import { refusalTexts } from "../../src/components/refusal-texts";
import { PASTE_BOX_RULES, type Arrived } from "../../src/rules/paste-box-rules";
import { SUGGESTION_RULES } from "../../src/rules/suggestion-rules";
import { MUSIC_APP_NOT_ANSWERING, readBop, readSuggestions } from "../../src/rules/read-answers";
import { refusalSentence } from "../../src/rules/refusal-sentence";
import { RULES } from "../../src/rules/look";
import { WAIT_RULES } from "../../src/rules/wait-rules";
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

it("the refusal sentences have a case for every Refusal code", () => {
  const cases = refusalSentences.cases.filter(({ builds }: { readonly builds: readonly string[] }) =>
    builds.includes("website"),
  );
  expect(REFUSAL_CODES.filter((code) => !cases.some((one: { readonly code: string }) => one.code === code))).toEqual(
    [],
  );
});

eachCase(
  "the refusal sentences (refusal-sentences.json)",
  ruleFile(refusalSentences),
  ({ code, values, pasteInstead, on, en }) => `${code} ${quoted({ values, pasteInstead })} on ${on} → ${quoted(en)}`,
  ({ code, values, pasteInstead, en, de }) => {
    const refusal = { code, values: Object.fromEntries(Object.entries(values)), pasteInstead };
    expect({
      en: refusalSentence(refusalTexts("en"), refusal),
      de: refusalSentence(refusalTexts("de"), refusal),
    }).toEqual({ en, de });
  },
);

it("a kind to paste instead the page doesn't know gets no hint", () => {
  const pasteInstead = { kind: "aKindNoPageKnows", musicApps: [{ id: "spotify", name: "Spotify" }] };
  expect(refusalSentence(refusalTexts("en"), { code: "notALink", values: {}, pasteInstead })).toBe(
    "That doesn't look like a link.",
  );
});

it.each(["toString", "constructor"] as const)(
  "a prototype property name %s as refusal code falls back without throwing",
  (code) => {
    const texts = refusalTexts("en");
    expect(refusalSentence(texts, { code, values: {}, pasteInstead: null })).toBe(texts["noSuchEndpoint"]);
  },
);

it.each(["toString", "constructor"] as const)(
  "a prototype property name %s as pasteInstead kind gets no hint",
  (kind) => {
    const pasteInstead = { kind, musicApps: [{ id: "spotify", name: "Spotify" }] };
    expect(refusalSentence(refusalTexts("en"), { code: "notALink", values: {}, pasteInstead })).toBe(
      "That doesn't look like a link.",
    );
  },
);

it("a placeholder matching a prototype property name on values falls back without throwing", () => {
  expect(
    refusalSentence(
      { custom: "Hi {toString}", noSuchEndpoint: "Fallback" },
      { code: "custom", values: {}, pasteInstead: null },
    ),
  ).toBe("Fallback");
});

it("the give-up shows Try again as its refusal's case says", () => {
  const started = WAIT_RULES.start(WAIT_RULES.atRest(""), 0, "a paste", "a paste", null);
  const { note } = WAIT_RULES.clock(started, RULES.giveUp);
  const sentence = ruleFile(refusalSentences).cases.find(({ code }) => code === note?.says);
  expect(sentence?.canRetry).toBeDefined();
  expect(note?.tryAgain).toBe(sentence?.canRetry);
});

eachCase(
  "reading a refusal (reading-a-refusal.json)",
  ruleFile(readingARefusal),
  ({ has, then }) => `${has} → ${then}`,
  ({ answer, then, reads }) => {
    const read = readBop(JSON.stringify(answer));
    expect(read).toEqual({ refusal: reads ?? MUSIC_APP_NOT_ANSWERING });
    if (reads === null) expect(MUSIC_APP_NOT_ANSWERING.code).toBe(then);
  },
);

eachCase(
  "reading Suggestions (reading-suggestions.json)",
  ruleFile(readingSuggestions),
  ({ has, then }) => `${has} → ${then}`,
  ({ answer, then, reads }) => {
    const read = readSuggestions(JSON.stringify(answer));
    if (reads === null) expect(typeof read.answer === "string" ? read.answer : read.answer.code).toBe(then);
    else expect(read).toEqual({ answer: reads.length === 0 ? "no songs" : "songs", songs: reads });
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
