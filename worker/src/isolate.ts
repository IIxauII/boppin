import { isolateParts } from "./isolate-parts";
import { log } from "./lib/log";
import type { LookBase } from "./looks/look-parts";

const now = () => Date.now();
export const {
  itunesGate,
  watched: fetcher,
  tidal,
  routerOptions,
} = isolateParts({ fetcher: (url, init) => fetch(url, init), now, log, sharedCache: () => caches.default });
export const base: LookBase = { now, log };
