export const CARRIED_KEY = "boppin-record";

/** `at` in milliseconds of the turning, `rpm` in turns a minute; unknown, as they come out of sessionStorage. */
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
