// The numbers the rule cases in libs/*/cases/ pin: the waits, the limits and the record's speeds. No case pins
// turnsHovered, which only boppin.de has: it is here beside the other speeds. Plain values with no imports, so
// @boppin/paste and @boppin/bop read them as they are (`@boppin/look/rules`); the writers check each is a Value and
// write it into every build with the rest of the look.

export const RULES = {
  takingAWhile: {
    kind: "time",
    about: "Into a wait, when a screen reader is told it is taking a while (`libs/paste/cases/the-wait.json`).",
    value: 2000,
  },
  giveUp: {
    kind: "time",
    about:
      "Into a wait, when it gives up as a music app not answering, which can be tried again (`libs/paste/cases/the-wait.json`). The request's own limit is longer.",
    value: 10000,
  },
  autoOpenWithin: {
    kind: "time",
    about:
      "A Saved music app's real link found later than this after the Bop page started loading is not Auto-opened (`libs/bop/cases/auto-open.json`): later, a phone may no longer open a music app without a tap (Android Chrome: 15 s).",
    value: 10000,
  },
  liveLinksFor: {
    kind: "time",
    about:
      "How long a Bop page takes Live links, since its bop was asked for (`libs/bop/cases/live-links.json`), and the Worker's look lock: a paste's request lives up to 30 s after its answer, and the lock outlasts it a little.",
    value: 35000,
  },
  turnsAtRest: {
    kind: "number",
    about: "The record's turns a minute at rest and on the Bop page (`libs/paste/cases/the-wait.json`).",
    value: 2,
  },
  turnsTapped: { kind: "number", about: "The record's turns a minute after a tap: a tap means play.", value: 16 },
  turnsWaiting: { kind: "number", about: "The record's turns a minute while a wait runs.", value: 25 },
  turnsHovered: {
    kind: "number",
    about: "The record's turns a minute under a mouse pointer, on boppin.de alone.",
    value: 5,
  },
  sleeveCoverTries: {
    kind: "count",
    about: "How many times the sleeve's cover is tried (`libs/bop/cases/covers.json`).",
    value: 2,
  },
  sleeveCoverApart: { kind: "time", about: "Between two tries of the sleeve's cover.", value: 2000 },
  suggestionCoverTries: { kind: "count", about: "How many times a Suggestion's cover is tried.", value: 1 },
  longestPaste: {
    kind: "count",
    about:
      "The longest text boppin takes, in UTF-16 code units counted before any trimming (`libs/paste/cases/longest-paste.json`).",
    value: 2048,
  },
  songSearchLetters: {
    kind: "count",
    about:
      "How many letters a Song search needs, in Unicode code points counted after trimming (`libs/paste/cases/song-search-letters.json`).",
    value: 3,
  },
} as const;
