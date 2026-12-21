import { RULES } from "./look";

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

interface WaitRules {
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

export const WAIT_RULES: WaitRules = {
  due(wait) {
    if (wait.is !== "waiting") return null;
    return wait.startedAt + (wait.saidTakingAWhile ? RULES.giveUp : RULES.takingAWhile);
  },
  clock(wait, now) {
    let at = wait;
    if (at.is === "waiting" && !at.saidTakingAWhile && now >= at.startedAt + RULES.takingAWhile) {
      at = Object.assign({}, at, { saidTakingAWhile: true, told: at.told.concat(["takingAWhile"]) });
    }
    if (at.is === "waiting" && now >= at.startedAt + RULES.giveUp) {
      at = Object.assign({}, at, {
        is: "refused",
        note: { says: "musicAppNotAnswering", tryAgain: true },
        told: at.told.concat(["musicAppNotAnswering"]),
      });
    }
    return at;
  },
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
    const at = WAIT_RULES.clock(wait, now);
    if (at.is !== "refused" || at.note?.tryAgain !== true || at.asksFor === null) return at;
    return WAIT_RULES.start(at, now, at.box, at.asksFor, at.cover);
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
  answer(wait, to, now, answer) {
    const at = WAIT_RULES.clock(wait, now);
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
