import { type Asked, pageRenderer } from "@boppin/website";
import type { Context, MiddlewareHandler } from "hono";
import { describe, logError } from "../../lib/log";
import type { Web } from "../types";

function asked(c: Context<Web>): Asked {
  const { origin, pathname } = c.get("url");
  return {
    accept: c.req.header("Accept") ?? null,
    origin,
    markdownFailed: (error) => {
      logError({ event: "markdown_failed", path: pathname, error: describe(error) });
    },
  };
}

export const setPageRenderer: MiddlewareHandler<Web> = (c, next) => {
  c.setRenderer(pageRenderer(asked(c)));
  return next();
};
