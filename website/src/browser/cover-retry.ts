import { COVER_RULES, type Cover } from "../cover-rules";

/** A timer can fire a little before its time as performance.now() counts it: then it waits on. */
export function tryCoverAgain(tried: Cover, retry: (again: Cover) => void): void {
  if (tried.nextTryAt === null) return;
  setTimeout(
    () => {
      const due = COVER_RULES.clock(tried, performance.now());
      if (due.tries === tried.tries) tryCoverAgain(tried, retry);
      else retry(due);
    },
    Math.max(0, tried.nextTryAt - performance.now()),
  );
}
