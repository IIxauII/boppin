import { refused } from "@boppin/paste";
import type { Context, MiddlewareHandler } from "hono";
import { routePath } from "hono/route";
import type { Api } from "../types";
import { refusalAnswer } from "./answers";

/** An endpoint's address as the log names it, without the share ID, which is a value. */
export function endpointName(c: Context<Api>): string {
  return routePath(c).replace(":id", "<id>");
}

function isJsonContentType(header: string | undefined): boolean {
  return header?.split(";", 1)[0]?.trim().toLowerCase() === "application/json";
}

/**
 * For a route on `all`, as Hono runs a `get` for a HEAD too: a read of a bop can start a Re-check, which a link
 * checker's HEAD shouldn't.
 */
export function only(...methods: readonly string[]): MiddlewareHandler<Api> {
  return (c, next) => {
    if (!methods.includes(c.req.method)) {
      const headers = { Allow: methods.join(", ") };
      return Promise.resolve(refusalAnswer(endpointName(c), refused("noSuchEndpoint"), [], { status: 405, headers }));
    }
    if (c.req.method === "POST" && !isJsonContentType(c.req.header("Content-Type"))) {
      return Promise.resolve(refusalAnswer(endpointName(c), refused("noSuchEndpoint"), [], { status: 415 }));
    }
    return next();
  };
}
