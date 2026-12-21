import { COVER_RULES, type Cover } from "../rules/cover-rules";
import { atTime } from "./at-time";

export function retryCover(tried: Cover, retry: (again: Cover) => void): void {
  if (tried.nextTryAt === null) return;
  atTime(tried.nextTryAt, () => {
    const due = COVER_RULES.clock(tried, performance.now());
    // A timer can fire a little before its time as performance.now() counts it: then it waits on.
    if (due.tries === tried.tries) retryCover(tried, retry);
    else retry(due);
  });
}
