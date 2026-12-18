// The head script and the page's own are two files, so the record's angle and speed pass between them on `window`.
export interface CarriedRecord {
  readonly at?: number;
  readonly rpm?: number;
}

declare global {
  interface Window {
    carriedRecord?: CarriedRecord;
    carryRecord?: (carried: CarriedRecord) => void;
  }
}

export const CARRIED_KEY = "boppin-record";
