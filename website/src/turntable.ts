// The record's speeds, which boppin.de shares with the boppin apps, pinned by `@boppin/paste/cases/the-wait.json`.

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

const TURNS: Turns = { rest: 2, hover: 5, tap: 16, wait: 25 };

export const TURNTABLE = turntable(TURNS);

export function turntableScript(name: string): string {
  return `var ${name} = (${turntable.toString()})(${JSON.stringify(TURNS)});`;
}
