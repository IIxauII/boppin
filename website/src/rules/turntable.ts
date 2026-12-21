import { RULES } from "./look";

interface Turntable {
  readonly turnsPerMinute: (record: {
    readonly waiting: boolean;
    readonly tapped: boolean;
    readonly hovered: boolean;
  }) => number;
}

export const TURNTABLE: Turntable = {
  turnsPerMinute(record) {
    if (record.waiting) return RULES.turnsWaiting;
    if (record.tapped) return RULES.turnsTapped;
    return record.hovered ? RULES.turnsHovered : RULES.turnsAtRest;
  },
};
