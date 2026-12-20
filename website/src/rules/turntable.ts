import { RULES } from "./look";

interface Turns {
  readonly rest: number;
  readonly hover: number;
  readonly tap: number;
  readonly wait: number;
}

export interface Turntable {
  readonly turnsPerMinute: (record: {
    readonly waiting: boolean;
    readonly tapped: boolean;
    readonly hovered: boolean;
  }) => number;
}

/** Inlined into a page script: it holds no named function and reads only its arguments (src/rules/inlined-rules.ts). */
export function turntable(turns: Turns): Turntable {
  return {
    turnsPerMinute(record) {
      if (record.waiting) return turns.wait;
      if (record.tapped) return turns.tap;
      return record.hovered ? turns.hover : turns.rest;
    },
  };
}

const TURNS: Turns = {
  rest: RULES.turnsAtRest,
  hover: RULES.turnsHovered,
  tap: RULES.turnsTapped,
  wait: RULES.turnsWaiting,
};

export const TURNTABLE = turntable(TURNS);

export function turntableScript(name: string): string {
  return `var ${name} = (${turntable.toString()})(${JSON.stringify(TURNS)});`;
}
