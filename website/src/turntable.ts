import { RULES } from "./look";

// The record's speeds, which boppin.de shares with the boppin apps, pinned by `@boppin/paste/cases/the-wait.json`.

interface Turns {
  readonly rest: number;
  /** boppin.de's own: under a mouse pointer. */
  readonly hover: number;
  /** After a tap: a tap means play. */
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

/** The record script inlines this function's source, as the landing script does `waitRules`'; it holds no named function for the same reason. */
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
