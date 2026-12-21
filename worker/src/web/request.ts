import { readerFrom, type Reader } from "@boppin/website";
import { describe, logError } from "../lib/log";

export function readerOf(request: Request): Reader {
  return readerFrom((name) => request.headers.get(name), request.cf?.country);
}

export function visitorOf(request: Request): string | null {
  return request.headers.get("CF-Connecting-IP");
}

export function logUnhandled({ pathname }: URL, error: unknown): void {
  logError({ event: "unhandled", path: pathname, error: describe(error) });
}
