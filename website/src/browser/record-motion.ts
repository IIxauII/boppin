import { RECORD } from "../rules/look";

const NUDGE = 3;
const NUDGE_MAX = 14;

/** The speeds are in turns a minute, the lean in degrees. */
interface Goal {
  readonly speed: number;
  readonly leanX: number;
  readonly leanY: number;
}

export interface Motion extends Goal {
  /** What the pointer's turning adds to the speed, until it wears off. */
  readonly push: number;
}

export function nudged(motion: Motion, degrees: number): Motion {
  const push = Math.max(-NUDGE_MAX, Math.min(NUDGE_MAX, motion.push + (degrees / 90) * NUDGE));
  return { ...motion, push };
}

function eased(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

/** One frame on, `ms` after the last. */
export function moved(motion: Motion, goal: Goal, ms: number): { readonly motion: Motion; readonly settled: boolean } {
  const passed = Math.min(RECORD.speedStepMost, ms);
  const share = (over: number) => 1 - Math.exp(-passed / over);
  const speed = eased(motion.speed, goal.speed, share(goal.speed > motion.speed ? RECORD.speedUp : RECORD.speedDown));
  const push = eased(motion.push, 0, share(1400));
  const leanX = eased(motion.leanX, goal.leanX, share(220));
  const leanY = eased(motion.leanY, goal.leanY, share(220));
  const settled =
    Math.abs(goal.speed - speed) < 0.02 &&
    Math.abs(push) < 0.02 &&
    Math.abs(goal.leanX - leanX) + Math.abs(goal.leanY - leanY) < 0.01;
  return { motion: settled ? { ...goal, push: 0 } : { speed, push, leanX, leanY }, settled };
}
