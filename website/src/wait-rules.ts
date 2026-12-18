import { partsSource } from "./inlined-rules";
import { RULES } from "./look";

// The wait's rule, which boppin.de shares with the boppin apps, pinned by `@boppin/paste/cases/the-wait.json`.

interface WaitInputs {
  /** When a screen reader is told the wait is taking a while. */
  takingAWhileMs: number;
  /** When the wait gives up. */
  giveUpMs: number;
}

/** What a screen reader has been told, by the texts' names; a refusal's own message is "the reason". */
export type Told = "pasteBoxBopping" | "takingAWhile" | "musicAppNotAnswering" | "the reason" | "tryAgain";

/** What a refusal's note says: the refusal's own message, the give-up's, or nothing but Try again after no answer. */
export type NoteSays = { reason: string } | "musicAppNotAnswering" | null;

export interface Wait {
  is: "at rest" | "waiting" | "landed" | "refused";
  /** Waits started so far: an answer names the one it is for. */
  wait: number;
  startedAt: number;
  /** The box's text. */
  box: string;
  /** What the wait asks for, or what was refused: Try again asks for it again. */
  asksFor: string | null;
  /** The cover of the Suggestion it asks for, null for a paste. */
  cover: string | null;
  note: { says: NoteSays; tryAgain: boolean } | null;
  saidTakingAWhile: boolean;
  told: Told[];
}

/** `noAnswer`: no connection, or an answer that is none of the others. */
export type Answer = { bop: true } | { refused: string; canRetry: boolean } | { noAnswer: true };

/** What the first screen draws of a wait. */
export interface Shows {
  /** The box greyed, taking no focus and no typing. A landed wait keeps it so until the Bop page takes the screen's place. */
  boxHeld: boolean;
  /** The record turns at the wait's speed. */
  waiting: boolean;
  /** What the status line says, hidden from sight: the wait's latest words, by the texts' names. */
  statusLine: "pasteBoxBopping" | "takingAWhile" | null;
  note: Wait["note"];
  /** The clear button (×): once the box holds text, never during a wait. */
  clearButton: boolean;
  /** The picked Suggestion's cover, the record's label until the Bop page takes the screen's place; null for the record's own. */
  label: string | null;
}

export interface WaitRules {
  atRest(box: string): Wait;
  start(wait: Wait, now: number, box: string, asksFor: string, cover: string | null): Wait;
  /** When `clock` next changes the wait, or null when it never does. */
  due(wait: Wait): number | null;
  /** The wait as it stands at `now`, with the 2 s line and the give-up in. */
  clock(wait: Wait, now: number): Wait;
  /** An answer to wait number `to`, dropped if that wait is over. */
  answer(wait: Wait, to: number, now: number, answer: Answer): Wait;
  tryAgain(wait: Wait, now: number): Wait;
  /** The box changed under the person's hands; a wait's greyed box can't. */
  changed(wait: Wait, box: string): Wait;
  back(wait: Wait): Wait;
  shows(wait: Wait): Shows;
}

// The landing script inlines the source of each function below, so the page runs what the tests check. Each reads
// nothing outside its arguments, and holds no named function: the Worker's bundler (keepNames) puts a call to its own
// helper after each one, which the page doesn't have.

type ClockRules = Pick<WaitRules, "due" | "clock">;

/** What time does to a wait. */
function waitClock(inputs: WaitInputs): ClockRules {
  return {
    due(wait) {
      if (wait.is !== "waiting") return null;
      return wait.startedAt + (wait.saidTakingAWhile ? inputs.giveUpMs : inputs.takingAWhileMs);
    },
    clock(wait, now) {
      let at = wait;
      if (at.is === "waiting" && !at.saidTakingAWhile && now >= at.startedAt + inputs.takingAWhileMs) {
        at = Object.assign({}, at, { saidTakingAWhile: true, told: at.told.concat(["takingAWhile"]) });
      }
      if (at.is === "waiting" && now >= at.startedAt + inputs.giveUpMs) {
        at = Object.assign({}, at, {
          is: "refused",
          note: { says: "musicAppNotAnswering", tryAgain: true },
          told: at.told.concat(["musicAppNotAnswering"]),
        });
      }
      return at;
    },
  };
}

/** What the person does to it. */
function waitMoves(time: ClockRules): Pick<WaitRules, "atRest" | "start" | "tryAgain" | "changed" | "back"> {
  const moves: ReturnType<typeof waitMoves> = {
    atRest(box) {
      return {
        is: "at rest",
        wait: 0,
        startedAt: 0,
        box,
        asksFor: null,
        cover: null,
        note: null,
        saidTakingAWhile: false,
        told: [],
      };
    },
    start(wait, now, box, asksFor, cover) {
      return {
        is: "waiting",
        wait: wait.wait + 1,
        startedAt: now,
        box,
        asksFor,
        cover,
        note: null,
        saidTakingAWhile: false,
        told: wait.told.concat(["pasteBoxBopping"]),
      };
    },
    tryAgain(wait, now) {
      const at = time.clock(wait, now);
      if (at.is !== "refused" || !at.note || !at.note.tryAgain || at.asksFor === null) return at;
      return moves.start(at, now, at.box, at.asksFor, at.cover);
    },
    changed(wait, box) {
      if (wait.is === "waiting") return wait;
      return Object.assign({}, wait, { is: "at rest", box, asksFor: null, cover: null, note: null });
    },
    // A wait stops as a refusal does, without the note; back from the Bop page the box is empty.
    back(wait) {
      if (wait.is === "waiting") return Object.assign({}, wait, { is: "at rest", asksFor: null, cover: null });
      if (wait.is === "landed") return Object.assign({}, wait, { is: "at rest", box: "", asksFor: null, cover: null });
      return wait;
    },
  };
  return moves;
}

/** What an answer does to it. */
function waitAnswers(time: ClockRules): Pick<WaitRules, "answer"> {
  return {
    answer(wait, to, now, answer) {
      const at = time.clock(wait, now);
      if (at.is !== "waiting" || to !== at.wait) return at;
      if ("bop" in answer) return Object.assign({}, at, { is: "landed", note: null });
      if ("noAnswer" in answer)
        return Object.assign({}, at, {
          is: "refused",
          note: { says: null, tryAgain: true },
          told: at.told.concat(["tryAgain"]),
        });
      return Object.assign({}, at, {
        is: "refused",
        note: { says: { reason: answer.refused }, tryAgain: answer.canRetry },
        told: at.told.concat(["the reason"]),
      });
    },
  };
}

/** What the first screen draws of it. */
function waitPicture(): Pick<WaitRules, "shows"> {
  return {
    shows(wait) {
      const waiting = wait.is === "waiting";
      const boxHeld = waiting || wait.is === "landed";
      // Not `at(-1)`: it runs in the page, and Safari has that only from 15.4.
      const [latest] = wait.told.slice(-1);
      return {
        boxHeld,
        waiting,
        statusLine: waiting && (latest === "pasteBoxBopping" || latest === "takingAWhile") ? latest : null,
        note: wait.is === "refused" ? wait.note : null,
        clearButton: !boxHeld && wait.box !== "",
        label: boxHeld ? wait.cover : null,
      };
    },
  };
}

const PARTS = { waitClock, waitMoves, waitAnswers, waitPicture };

function waitRules(inputs: WaitInputs, parts: typeof PARTS): WaitRules {
  const time = parts.waitClock(inputs);
  return Object.assign(time, parts.waitMoves(time), parts.waitAnswers(time), parts.waitPicture());
}

const INPUTS: WaitInputs = { takingAWhileMs: RULES.takingAWhile, giveUpMs: RULES.giveUp };

export const WAIT_RULES = waitRules(INPUTS, PARTS);

/** For a page script: a `var` holding the rules, run from the same source. */
export function waitRulesScript(name: string): string {
  const inputs = Object.entries(INPUTS).map(([key, value]) => `${key}: ${String(value)}`);
  return `var ${name} = (${waitRules.toString()})({ ${inputs.join(", ")} }, ${partsSource(PARTS)});`;
}
