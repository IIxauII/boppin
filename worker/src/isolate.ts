/** What this isolate keeps for every invocation, for the Worker, its lines and its steps alike. */
import { isolateParts } from "./isolate-parts";
import { log } from "./lib/log";
import type { LookBase } from "./look-parts";

const now = () => Date.now();
export const {
  itunesGate,
  watched: fetcher,
  tidal,
  routerOptions,
} = isolateParts({ fetcher: (url, init) => fetch(url, init), now, log, sharedCache: () => caches.default });
// One for the request's store and for every step: `isDue` compares this clock with the time a record step wrote.
export const base: LookBase = { now, log };
