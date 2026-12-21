import { partsSource } from "./inlined-rules";
import { RULES } from "./look";

interface WaitInputs {
  readonly takingAWhileMs: number;
  readonly giveUpMs: number;
}

export type Told = "pasteBoxBopping" | "takingAWhile" | "musicAppNotAnswering" | "the reason" | "tryAgain";

export type NoteSays = { readonly reason: string } | "musicAppNotAnswering" | null;

export interface Wait {
  readonly is: "at rest" | "waiting" | "landed" | "refused";
  readonly wait: number;
  readonly startedAt: number;
  readonly box: string;
  readonly asksFor: string | null;
  readonly cover: string | null;
  readonly note: { readonly says: NoteSays; readonly tryAgain: boolean } | null;
  readonly saidTakingAWhile: boolean;
  readonly told: readonly Told[];
}

export type Answer =
  | { readonly bop: true }
  | { readonly refused: string; readonly canRetry: boolean }
  | { readonly noAnswer: true };

export interface Shows {
  readonly boxHeld: boolean;
  readonly waiting: boolean;
  readonly statusLine: "pasteBoxBopping" | "takingAWhile" | null;
  readonly note: Wait["note"];
  readonly clearButton: boolean;
  readonly label: string | null;
}

export interface WaitRules {
  readonly atRest: (box: string) => Wait;
  readonly start: (wait: Wait, now: number, box: string, asksFor: string, cover: string | null) => Wait;
  readonly due: (wait: Wait) => number | null;
  readonly clock: (wait: Wait, now: number) => Wait;
  readonly answer: (wait: Wait, to: number, now: number, answer: Answer) => Wait;
  readonly tryAgain: (wait: Wait, now: number) => Wait;
  readonly changed: (wait: Wait, box: string) => Wait;
  readonly back: (wait: Wait) => Wait;
  readonly shows: (wait: Wait) => Shows;
}

// Inlined into a page script: each function below holds no named function and reads only its arguments
// (src/rules/inlined-rules.ts).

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
      if (wait.is === "waiting" || wait.is === "landed") return wait;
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
      // Not `at(-1)`: this runs in the page, and Safari has that only from 15.4.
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

export function waitRulesScript(name: string): string {
  const inputs = Object.entries(INPUTS).map(([key, value]: readonly [string, number]) => `${key}: ${String(value)}`);
  return `var ${name} = (${waitRules.toString()})({ ${inputs.join(", ")} }, ${partsSource(PARTS)});`;
}
