import { partsSource } from "./inlined-rules";
import { RULES } from "./look";

// The wait's rule, which boppin.de shares with the boppin apps, pinned by `@boppin/paste/cases/the-wait.json`.

interface WaitInputs {
  /** When a screen reader is told the wait is taking a while. */
  readonly takingAWhileMs: number;
  /** When the wait gives up. */
  readonly giveUpMs: number;
}

/** What a screen reader has been told, by the texts' names; a refusal's own message is "the reason". */
export type Told = "pasteBoxBopping" | "takingAWhile" | "musicAppNotAnswering" | "the reason" | "tryAgain";

/** What a refusal's note says: the refusal's own message, the give-up's, or nothing but Try again after no answer. */
export type NoteSays = { readonly reason: string } | "musicAppNotAnswering" | null;

export interface Wait {
  readonly is: "at rest" | "waiting" | "landed" | "refused";
  /** Waits started so far: an answer names the one it is for. */
  readonly wait: number;
  readonly startedAt: number;
  /** The box's text. */
  readonly box: string;
  /** What the wait asks for, or what was refused: Try again asks for it again. */
  readonly asksFor: string | null;
  /** The cover of the Suggestion it asks for, null for a paste. */
  readonly cover: string | null;
  readonly note: { readonly says: NoteSays; readonly tryAgain: boolean } | null;
  readonly saidTakingAWhile: boolean;
  readonly told: readonly Told[];
}

/** `noAnswer`: no connection, or an answer that is none of the others. */
export type Answer =
  | { readonly bop: true }
  | { readonly refused: string; readonly canRetry: boolean }
  | { readonly noAnswer: true };

/** What the first screen draws of a wait. */
export interface Shows {
  /** The box greyed, taking no focus and no typing. A landed wait keeps it so until the Bop page takes the screen's place. */
  readonly boxHeld: boolean;
  /** The record turns at the wait's speed. */
  readonly waiting: boolean;
  /** What the status line says, hidden from sight: the wait's latest words, by the texts' names. */
  readonly statusLine: "pasteBoxBopping" | "takingAWhile" | null;
  readonly note: Wait["note"];
  /** The clear button (×): once the box holds text, never during a wait. */
  readonly clearButton: boolean;
  /** The picked Suggestion's cover, the record's label until the Bop page takes the screen's place; null for the record's own. */
  readonly label: string | null;
}

export interface WaitRules {
  readonly atRest: (box: string) => Wait;
  readonly start: (wait: Wait, now: number, box: string, asksFor: string, cover: string | null) => Wait;
  /** When `clock` next changes the wait, or null when it never does. */
  readonly due: (wait: Wait) => number | null;
  /** The wait as it stands at `now`, with the 2 s line and the give-up in. */
  readonly clock: (wait: Wait, now: number) => Wait;
  /** An answer to wait number `to`, dropped if that wait is over. */
  readonly answer: (wait: Wait, to: number, now: number, answer: Answer) => Wait;
  readonly tryAgain: (wait: Wait, now: number) => Wait;
  /** The box changed under the person's hands; a wait's greyed box can't. */
  readonly changed: (wait: Wait, box: string) => Wait;
  readonly back: (wait: Wait) => Wait;
  readonly shows: (wait: Wait) => Shows;
}

// The landing script inlines each function below: what that asks of them is in inlined-rules.ts.

type ClockRules = Pick<WaitRules, "due" | "clock">;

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

/** What the person does to a wait. */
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

const PARTS = { waitClock, waitMoves, waitAnswers, waitPicture } as const;

function waitRules(inputs: WaitInputs, parts: typeof PARTS): WaitRules {
  const time = parts.waitClock(inputs);
  return Object.assign(time, parts.waitMoves(time), parts.waitAnswers(time), parts.waitPicture());
}

const INPUTS: WaitInputs = { takingAWhileMs: RULES.takingAWhile, giveUpMs: RULES.giveUp };

export const WAIT_RULES = waitRules(INPUTS, PARTS);

/** For a page script: a `var` holding the rules, run from the same source. */
export function waitRulesScript(name: string): string {
  const inputs = Object.entries(INPUTS).map(([key, value]: readonly [string, number]) => `${key}: ${String(value)}`);
  return `var ${name} = (${waitRules.toString()})({ ${inputs.join(", ")} }, ${partsSource(PARTS)});`;
}
