// The wait's rule, which boppin.de shares with the boppin apps, pinned by `@boppin/paste/cases/the-wait.json`.

interface WaitInputs {
  /** When a screen reader is told the wait is taking a while. */
  takingAWhileMs: number;
  /** When the wait gives up. */
  giveUpMs: number;
}

/** What a screen reader has been told, by the texts' names; a refusal's own message is "the reason". */
export type Told = "pasteBoxBopping" | "takingAWhile" | "musicAppNotAnswering" | "the reason";

export interface Wait {
  is: "at rest" | "waiting" | "landed" | "refused";
  /** Waits started so far: an answer names the one it is for. */
  wait: number;
  startedAt: number;
  /** The box's text. */
  box: string;
  /** What the wait asks for, or what was refused: Try again asks for it again. */
  asksFor: string | null;
  /** The note's message: a refusal's own, or the give-up's. */
  note: { message: string | null; tryAgain: boolean } | null;
  saidTakingAWhile: boolean;
  told: Told[];
}

export type Answer = { bop: true } | { refused: string; canRetry: boolean };

export interface WaitRules {
  atRest(box: string): Wait;
  start(wait: Wait, now: number, box: string, asksFor: string): Wait;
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
}

/**
 * The landing script inlines this function's source, so the page runs what the tests check. It
 * reads nothing outside its arguments, and holds no named function: the Worker's bundler (keepNames)
 * puts a call to its own helper after each one, which the page doesn't have.
 */
export function waitRules(inputs: WaitInputs): WaitRules {
  const rules: WaitRules = {
    atRest(box) {
      return { is: "at rest", wait: 0, startedAt: 0, box, asksFor: null, note: null, saidTakingAWhile: false, told: [] };
    },
    start(wait, now, box, asksFor) {
      return { is: "waiting", wait: wait.wait + 1, startedAt: now, box, asksFor, note: null, saidTakingAWhile: false, told: wait.told.concat(["pasteBoxBopping"]) };
    },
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
        at = Object.assign({}, at, { is: "refused", note: { message: null, tryAgain: true }, told: at.told.concat(["musicAppNotAnswering"]) });
      }
      return at;
    },
    answer(wait, to, now, answer) {
      const at = rules.clock(wait, now);
      if (at.is !== "waiting" || to !== at.wait) return at;
      if ("bop" in answer) return Object.assign({}, at, { is: "landed", note: null });
      return Object.assign({}, at, { is: "refused", note: { message: answer.refused, tryAgain: answer.canRetry }, told: at.told.concat(["the reason"]) });
    },
    tryAgain(wait, now) {
      const at = rules.clock(wait, now);
      if (at.is !== "refused" || !at.note || !at.note.tryAgain || at.asksFor === null) return at;
      return rules.start(at, now, at.box, at.asksFor);
    },
    changed(wait, box) {
      if (wait.is === "waiting") return wait;
      return Object.assign({}, wait, { is: "at rest", box, asksFor: null, note: null });
    },
    // A wait stops as a refusal does, without the note; back from the Bop page the box is empty.
    back(wait) {
      if (wait.is === "waiting") return Object.assign({}, wait, { is: "at rest", asksFor: null });
      if (wait.is === "landed") return Object.assign({}, wait, { is: "at rest", box: "", asksFor: null });
      return wait;
    },
  };
  return rules;
}

const INPUTS: WaitInputs = { takingAWhileMs: 2000, giveUpMs: 15_000 };

export const WAIT_RULES = waitRules(INPUTS);

/** For a page script: a `var` holding the rules, run from the same source. */
export function waitRulesScript(name: string): string {
  const inputs = Object.entries(INPUTS).map(([key, value]) => `${key}: ${String(value)}`);
  return `var ${name} = (${waitRules.toString()})({ ${inputs.join(", ")} });`;
}

interface Turns {
  rest: number;
  /** boppin.de's own: under a mouse pointer. */
  hover: number;
  /** After a tap: a tap means play. */
  tap: number;
  wait: number;
}

export interface Turntable {
  turnsPerMinute(record: { waiting: boolean; tapped: boolean; hovered: boolean }): number;
}

/** The record script inlines this function's source, as the landing script does `waitRules`'. */
export function turntable(turns: Turns): Turntable {
  return {
    turnsPerMinute(record) {
      if (record.waiting) return turns.wait;
      if (record.tapped) return turns.tap;
      return record.hovered ? turns.hover : turns.rest;
    },
  };
}

const TURNS: Turns = { rest: 2, hover: 5, tap: 16, wait: 25 };

export const TURNTABLE = turntable(TURNS);

export function turntableScript(name: string): string {
  return `var ${name} = (${turntable.toString()})(${JSON.stringify(TURNS)});`;
}
