export const CARRIED_KEY = "boppin-record";

/**
 * The record's angle, as its animation's time in milliseconds, and its speed in turns a minute. Both numbers, but out of
 * sessionStorage, so unknown until read.
 */
export interface CarriedRecord {
  readonly at?: unknown;
  readonly rpm?: unknown;
}

declare global {
  interface Window {
    /** From the Bop page's head script to its own, which may run before the page is revealed or after. */
    carriedRecord?: Promise<CarriedRecord>;
  }
}
